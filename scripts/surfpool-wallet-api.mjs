import { createBankAdapter, bankUnits } from "./bank-adapter.mjs";
import { createPaymaster } from "./paymaster-service.mjs";
import { createMultiFundingService } from "./multi-funding-service.mjs";
import { spendCapacity } from "./spend-logic.mjs";
import { createSpendAdapter } from "./spend-adapter.mjs";
import { createSwapAdapter } from "./swap-adapter.mjs";
import { createManagedRegistry } from "./managed-registry.mjs";
import { createEarnAdapters, EARN_TOKENS } from "./earn-adapters.mjs";
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import * as anchor from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  VersionedTransaction,
  TransactionMessage,
  AddressLookupTableProgram,
  ComputeBudgetProgram,
  SYSVAR_CLOCK_PUBKEY,
  SYSVAR_SLOT_HASHES_PUBKEY,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync as ata,
  createAssociatedTokenAccountIdempotentInstruction as createAta,
  createTransferInstruction,
  getAccount,
  createSyncNativeInstruction,
} from "@solana/spl-token";
import { getDepositContext, getWithdrawContext } from "@jup-ag/lend/earn";
const root = process.env.SURFPOOL_STAGE || process.cwd();
const rpc = process.env.SURFPOOL_RPC_URL || "http://127.0.0.1:18999";
if (!["127.0.0.1", "localhost"].includes(new URL(rpc).hostname))
  throw Error("Local Surfpool only");
const admin = Keypair.fromSecretKey(
  Uint8Array.from(
    JSON.parse(await fs.readFile(path.join(root, "test-payer.json"), "utf8"))
  )
);
const idl = JSON.parse(
  await fs.readFile(path.join(root, "target/idl/solana_lending.json"), "utf8")
);
const jidl = JSON.parse(
  await fs.readFile(
    path.join(root, "sdk/protocol/jupiter/jupiter-lend.json"),
    "utf8"
  )
);
const connection = new Connection(rpc, "confirmed");
const bankDemo = await createBankAdapter({
  connection,
  tokens: EARN_TOKENS,
  configPath:
    process.env.BUNNY_BANK_CONFIG ||
    new URL("../../bank-test-dapp/deployment.json", import.meta.url),
});
const provider = new anchor.AnchorProvider(
  connection,
  new anchor.Wallet(admin),
  { commitment: "confirmed" }
);
const program = new anchor.Program(idl, provider),
  jupiter = new anchor.Program(jidl, provider);
const mint = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
const bn = (n) => new anchor.BN(String(n));
const pda = (...s) =>
  PublicKey.findProgramAddressSync(
    s.map((x) => (typeof x === "string" ? Buffer.from(x) : x.toBuffer())),
    program.programId
  )[0];
const config = pda("CONFIG"),
  feeConfig = pda("JUPITER_LEND", "FEE_CONFIG"),
  allowedToken = pda("JUPITER_LEND", "ALLOWED_TOKEN", mint);
let nonce = 100;
const lookupTables = new Map();
async function cheat(method, params) {
  const r = await fetch(rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }).then((r) => r.json());
  if (r.error) throw Error(JSON.stringify(r.error));
  return r.result;
}
async function adminSend(ix) {
  return sendAndConfirmTransaction(
    connection,
    new Transaction().add(
      ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: nonce++ }),
      ix
    ),
    [admin],
    { commitment: "confirmed" }
  );
}
async function syncForkClock() {
  if (process.env.SURFPOOL_SYNC_CLOCK !== "1") return;
  const clockAccount = await connection.getAccountInfo(SYSVAR_CLOCK_PUBKEY),
    timestamp = Number(clockAccount.data.readBigInt64LE(32)),
    now = Math.floor(Date.now() / 1000);
  if (timestamp < now) {
    await cheat("surfnet_timeTravel", [{ absoluteTimestamp: now * 1000 }]);
  }
}
await syncForkClock();
if (process.env.SURFPOOL_SYNC_CLOCK === "1") {
  const timer = setInterval(
    () =>
      syncForkClock().catch((e) =>
        console.error("Local fork clock sync:", e.message)
      ),
    30000
  );
  timer.unref();
}
const existing = await program.account.config.fetch(config);
if (!existing.authority.equals(admin.publicKey))
  throw Error("Isolated program admin mismatch");
await adminSend(
  await program.methods
    .configure({
      botServer: admin.publicKey,
      feeWallet: admin.publicKey,
      feeTokenMint: mint,
      feeAmount: bn(0),
    })
    .accountsStrict({ config, authority: admin.publicKey })
    .instruction()
);
await adminSend(
  await program.methods
    .updateJupiterFeeConfig(bn(500), bn(1000))
    .accountsStrict({
      config,
      feeConfig,
      authority: admin.publicKey,
      systemProgram: SystemProgram.programId,
    })
    .instruction()
);
if (!(await connection.getAccountInfo(allowedToken)))
  await adminSend(
    await program.methods
      .addJupiterAllowedToken()
      .accountsStrict({
        config,
        allowedToken,
        authority: admin.publicKey,
        tokenMint: mint,
        systemProgram: SystemProgram.programId,
      })
      .instruction()
  );
await adminSend(
  createAta(admin.publicKey, ata(mint, admin.publicKey), admin.publicKey, mint)
);
const earnAdapters = await createEarnAdapters({
  connection,
  program,
  provider,
  admin,
  root,
  adminSend,
});
const sponsoredEnabled = process.env.BUNNY_PAYMASTER_ENABLED === "1";
const spend = createSpendAdapter({
  nativeFeeReserveLamports: sponsoredEnabled ? 0n : 5000000n,
  program,
  readState: (owner) => snapshot(owner),
  earnAdapters,
  tokens: EARN_TOKENS,
});
const swap = createSwapAdapter({
  connection,
  spend,
  sponsored: sponsoredEnabled,
});
const fundedActions = await createMultiFundingService({
  bank: bankDemo,
  nativeFeeReserveLamports: sponsoredEnabled ? "0" : "20000000",
  connection,
  program,
  earnAdapters,
  readState: (owner) => snapshot(owner),
  tokens: EARN_TOKENS,
  admin,
  adminSend,
  storePath: path.join(root, "funded-action-plans.json"),
});
async function amount(address) {
  try {
    return (await getAccount(connection, address)).amount;
  } catch (e) {
    if (e.name === "TokenAccountNotFoundError") return 0n;
    throw e;
  }
}
async function context(owner) {
  return getDepositContext({ asset: mint, signer: owner, connection });
}
function addresses(owner, d) {
  const bank = pda("BANK_SMART_WALLET", owner);
  return {
    bank,
    smart: pda("SMART_WALLET", owner),
    userAta: ata(mint, owner),
    bankAta: ata(mint, bank, true),
    receiptAta: ata(d.fTokenMint, bank, true),
    position: pda("POSITION_INFO", owner, mint),
  };
}
async function clock() {
  return Number(
    (await connection.getAccountInfo(SYSVAR_CLOCK_PUBKEY)).data.readBigInt64LE(
      32
    )
  );
}
const protocolIds = {
  jupiter: "jup3YeL8QhtSx1e253b2FDvsMNC87fDrgQZivbrndc9",
  save: "So1endDq2YkqhipRh3WViPa8hdiSpxWy6z3Z6tMCpAo",
  wasabi: "spicyTHtbmarmUxwFSHYpA8G4uP2nRNq38RReMpoZ9c",
};
async function earnState(owner, smart, position) {
  const [wallet, c, ...configs] = await Promise.all([
    program.account.smartWallet.fetchNullable(smart),
    program.account.config.fetch(config),
    ...[
      ["JUPITER_LEND", "jupiterFeeConfig"],
      ["SAVE_LEND", "saveFeeConfig"],
      ["WASABI_LEND", "wasabiFeeConfig"],
    ].map(([prefix, name]) =>
      program.account[name].fetchNullable(pda(prefix, "FEE_CONFIG"))
    ),
  ]);
  const mode =
    !wallet || wallet.agent.equals(owner)
      ? "simple"
      : wallet.agent.equals(c.botServer)
      ? "pro"
      : "external";
  const protocolAddress = position?.protocol.toBase58();
  const protocol =
    !protocolAddress || protocolAddress === SystemProgram.programId.toBase58()
      ? null
      : Object.entries(protocolIds).find(
          ([, id]) => id === protocolAddress
        )?.[0] || "unknown";
  return {
    mode,
    agent: wallet?.agent.toBase58() || owner.toBase58(),
    pendingSwitch: wallet?.pendingSwitchAgent || false,
    protocol,
    valuationAvailable:
      !protocol || ["jupiter", "save", "wasabi"].includes(protocol),
    botConnected: await botReady(),
    fees: Object.fromEntries(
      ["jupiter", "save", "wasabi"].map((id, i) => [
        id,
        configs[i]
          ? {
              simpleBps: Number(
                configs[i].simpleEarnPerformanceFeePercent.toString()
              ),
              proBps: Number(
                configs[i].proEarnPerformanceFeePercent.toString()
              ),
            }
          : null,
      ])
    ),
  };
}
const snapshots = new Map();
async function cachedSnapshot(owner) {
  const key = owner.toBase58(),
    prev = snapshots.get(key);
  if (prev && (prev.pending || Date.now() - prev.at < 4000))
    return prev.promise;
  const entry = { at: Date.now(), pending: true, promise: snapshot(owner) };
  snapshots.set(key, entry);
  try {
    const value = await entry.promise;
    entry.pending = false;
    entry.at = Date.now();
    return value;
  } catch (e) {
    snapshots.delete(key);
    throw e;
  }
}
async function snapshot(owner) {
  const d = await context(owner),
    a = addresses(owner, d);
  const [
    sol,
    usdc,
    bank,
    shares,
    lending,
    position,
    time,
    smartAccount,
    tokenState,
  ] = await Promise.all([
    connection.getBalance(owner),
    amount(a.userAta),
    amount(a.bankAta),
    amount(a.receiptAta),
    jupiter.account.lending.fetch(d.lending),
    program.account.positionInfo.fetchNullable(a.position),
    clock(),
    connection.getAccountInfo(a.smart),
    earnAdapters.snapshot(owner),
  ]);
  const earn = await earnState(owner, a.smart, position),
    exchange = BigInt(lending.tokenExchangePrice.toString()),
    assets = (shares * exchange) / 1000000000000n;
  for (const [symbol, h] of Object.entries(tokenState.holdings)) {
    const protocol = tokenState.positions[symbol]?.protocol,
      fees = protocol ? earn.fees[protocol] : null,
      feeBps = (earn.mode === "simple" ? fees?.simpleBps : fees?.proBps) || 0;
    const earned = BigInt(h.earnUnits),
      principal = earned - BigInt(h.unrealizedProfitUnits),
      capacity = spendCapacity({
        wallet: BigInt(h.availableUnits),
        bank: BigInt(h.smartWalletUnits),
        earned,
        principal,
        feeBps,
      });
    Object.assign(h, {
      spendable:
        Number(capacity.spendable) / 10 ** EARN_TOKENS[symbol].decimals,
      spendableUnits: String(capacity.spendable),
      estimatedExitFee:
        Number(capacity.fee) / 10 ** EARN_TOKENS[symbol].decimals,
      earnFeeBps: feeBps,
    });
  }
  return {
    ...tokenState,
    earn,
    smartWalletReady: !!smartAccount,
    owner: owner.toBase58(),
    programId: program.programId.toBase58(),
    bank: a.bank.toBase58(),
    sol: sol / 1e9,
    solLamports: sol,
    usdc: Number(usdc) / 1e6,
    bankUsdc: Number(bank) / 1e6,
    shares: shares.toString(),
    exchangePrice: exchange.toString(),
    assets: Number(assets) / 1e6,
    principal: Number(position?.totalDeposited.toString() || 0) / 1e6,
    feesPaid: Number(position?.performanceFeePaid.toString() || 0) / 1e6,
    time,
    rateUpdatedAt: Number(lending.lastUpdateTimestamp.toString()),
  };
}
async function build(body, { sponsored = false } = {}) {
  if (body.action === "bankWithdraw") return bankDemo.build(body);
  if (body.action === "bankDeposit") {
    const decimals =
      body.asset === "SOL" ? 9 : EARN_TOKENS[body.asset]?.decimals;
    if (decimals === undefined) throw Error("Unsupported bank asset");
    const plan = await fundedActions.preview({
      owner: body.owner,
      action: {
        kind: "bankDeposit",
        asset: body.asset,
        units: String(bankUnits(body.amount, decimals)),
      },
    });
    const built = await fundedActions.build(
      { owner: body.owner, planId: plan.id, approvalHash: plan.approvalHash },
      { sponsored }
    );
    const a = plan.funding.allocated[body.asset],
      d = 10 ** decimals;
    return {
      ...built,
      funding: a
        ? {
            asset: body.asset,
            fromEarn: String(Number(a.fromEarn) / d),
            fromSmartWallet: String(Number(a.fromBank) / d),
            estimatedEarnFee: String(
              Number(
                plan.funding.redemptions.find((r) => r.asset === body.asset)
                  ?.expectedFee || 0
              ) / d
            ),
          }
        : null,
    };
  }

  if (body.owner) fundedActions.assertOwnerFree(body.owner);
  const owner = new PublicKey(body.owner),
    d = await context(owner),
    a = addresses(owner, d),
    ixs = [];
  const symbol = body.asset || "USDC",
    protocol = body.protocol || "jupiter";
  if (!["SOL", ...Object.keys(EARN_TOKENS)].includes(symbol))
    throw Error("Unsupported asset");
  const units = symbol === "SOL" ? 9 : EARN_TOKENS[symbol].decimals;
  let swapMeta, sendMeta;
  let n = 0n;
  if (["send", "deposit", "withdraw", "fundManaged"].includes(body.action)) {
    if (!/^\d+(\.\d+)?$/.test(body.amount || ""))
      throw Error("Invalid positive amount");
    const [w, f = ""] = body.amount.split(".");
    if (f.length > units) throw Error("Too many decimals");
    n = BigInt(w) * 10n ** BigInt(units) + BigInt(f.padEnd(units, "0"));
    if (n <= 0n || n > BigInt(Number.MAX_SAFE_INTEGER))
      throw Error("Amount out of range");
  }
  if (body.action === "send") {
    const to = new PublicKey(body.to);
    sendMeta = await spend.approve(body.spendQuoteId, owner, symbol, n, to);
    ixs.push(...(await spend.instructions(owner, sendMeta.plan)));
    if (to.equals(owner)) throw Error("Choose a different recipient");
    if (body.asset === "SOL")
      ixs.push(
        SystemProgram.transfer({ fromPubkey: owner, toPubkey: to, lamports: n })
      );
    else {
      const tokenMint = new PublicKey(EARN_TOKENS[symbol].mint),
        source = ata(tokenMint, owner),
        dest = ata(tokenMint, to);
      ixs.push(
        createAta(owner, dest, to, tokenMint),
        createTransferInstruction(source, dest, owner, n)
      );
    }
  } else if (body.action === "setup") {
    ixs.push(
      createAta(owner, a.userAta, owner, mint),
      createAta(owner, a.bankAta, a.bank, mint),
      createAta(owner, a.receiptAta, a.bank, d.fTokenMint)
    );
    if (!(await connection.getAccountInfo(a.smart)))
      ixs.push(
        await program.methods
          .initSmartWallet()
          .accountsStrict({
            config,
            smartWallet: a.smart,
            bankSmartWallet: a.bank,
            feeWallet: admin.publicKey,
            feeWalletTokenAta: ata(mint, admin.publicKey),
            userTokenAta: a.userAta,
            user: owner,
            tokenMint: mint,
            tokenProgram: TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
          })
          .instruction()
      );
  } else if (body.action === "delegate" || body.action === "reclaim") {
    const wallet = await program.account.smartWallet.fetch(a.smart);
    const target = body.action === "delegate" ? admin.publicKey : owner;
    if (wallet.agent.equals(target) && !wallet.pendingSwitchAgent)
      throw Error("Agent is already in the requested mode");
    if (wallet.pendingSwitchAgent)
      throw Error(
        "An agent change is already pending; retry registration confirmation"
      );
    ixs.push(
      await program.methods
        .requestSwitchAgent()
        .accountsStrict({
          config,
          smartWallet: a.smart,
          user: owner,
          systemProgram: SystemProgram.programId,
        })
        .instruction()
    );
  } else if (body.action === "fundAllManaged") {
    for (const token of Object.values(EARN_TOKENS)) {
      const tokenMint = new PublicKey(token.mint),
        source = ata(tokenMint, owner),
        n = await amount(source);
      if (n === 0n) continue;
      const dest = ata(tokenMint, a.bank, true);
      ixs.push(
        createAta(owner, dest, a.bank, tokenMint),
        createTransferInstruction(source, dest, owner, n)
      );
    }
    if (!ixs.length) throw Error("No supported tokens available to fund Pro");
  } else if (body.action === "fundManaged") {
    const token = EARN_TOKENS[symbol];
    if (!token) throw Error("Choose USDC, USDT or wSOL");
    const tokenMint = new PublicKey(token.mint),
      dest = ata(tokenMint, a.bank, true);
    ixs.push(
      createAta(owner, dest, a.bank, tokenMint),
      createTransferInstruction(ata(tokenMint, owner), dest, owner, n)
    );
  } else if (body.action === "swap") {
    swapMeta = await swap.build(body.quoteId, owner);
    ixs.push(...swapMeta.instructions);
  } else if (body.action === "deposit" || body.action === "withdraw") {
    ixs.push(
      ...(await earnAdapters.build(owner, symbol, protocol, body.action, n))
    );
  } else if (body.action === "refresh") {
    if (protocol !== "jupiter")
      throw Error("Refresh rate is only available for Jupiter");
    const market = await earnAdapters.resolve(owner, symbol, protocol),
      k = market.known;
    ixs.push(
      await jupiter.methods
        .updateRate()
        .accountsStrict({
          lending: k.lending,
          mint: market.mint,
          fTokenMint: market.receipt,
          supplyTokenReservesLiquidity: k.supplyTokenReservesLiquidity,
          rewardsRateModel: k.rewardsRateModel,
        })
        .instruction()
    );
  } else throw Error("Unknown action");
  const instructions = [
    ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: nonce++ }),
    ...ixs,
  ];
  if (
    body.action === "withdraw" ||
    body.action === "deposit" ||
    body.action === "swap" ||
    body.action === "send"
  ) {
    // Use an address lookup table to keep redemption plus bank->owner transfer atomic.
    const tableKey =
      swapMeta?.lookupKey ||
      (sendMeta
        ? [
            "send",
            owner.toBase58(),
            symbol,
            body.to,
            sendMeta.plan.protocol,
            sendMeta.plan.fromEarn > 0n ? "earn" : "wallet",
            sendMeta.plan.fromBank > 0n ? "bank" : "",
          ].join(":")
        : [owner.toBase58(), protocol, symbol, body.action].join(":"));
    let table = lookupTables.get(tableKey);
    if (!table) {
      const hashes = await connection.getAccountInfo(SYSVAR_SLOT_HASHES_PUBKEY);
      const recentSlot = Number(hashes.data.readBigUInt64LE(8));
      const [create, address] = AddressLookupTableProgram.createLookupTable({
        authority: admin.publicKey,
        payer: admin.publicKey,
        recentSlot,
      });
      await adminSend(create);
      const unique = new Map();
      for (const ix of instructions) {
        unique.set(ix.programId.toBase58(), ix.programId);
        for (const k of ix.keys)
          if (!k.isSigner) unique.set(k.pubkey.toBase58(), k.pubkey);
      }
      const keys = [...unique.values()];
      for (let i = 0; i < keys.length; i += 20)
        await adminSend(
          AddressLookupTableProgram.extendLookupTable({
            lookupTable: address,
            authority: admin.publicKey,
            payer: admin.publicKey,
            addresses: keys.slice(i, i + 20),
          })
        );
      // ALT addresses become usable in a later slot. Poll actual slot progression.
      table = (await connection.getAddressLookupTable(address)).value;
      if (!table) throw Error("Lookup table unavailable");
      for (let i = 0; i < 100; i++) {
        const clockAccount = await connection.getAccountInfo(
          SYSVAR_CLOCK_PUBKEY
        );
        if (
          Number(clockAccount.data.readBigUInt64LE(0)) >
          table.state.lastExtendedSlot
        )
          break;
        await new Promise((r) => setTimeout(r, 100));
      }
      lookupTables.set(tableKey, table);
    }
    const latest = await connection.getLatestBlockhash();
    const message = new TransactionMessage({
      payerKey: owner,
      recentBlockhash: latest.blockhash,
      instructions,
    }).compileToV0Message([table]);
    const tx = new VersionedTransaction(message);
    const serialized = tx.serialize();
    if (serialized.length > 1232)
      throw Error("Versioned transaction still exceeds packet limit");
    if (
      !sponsored &&
      (sendMeta?.plan.fromEarn > 0n ||
        sendMeta?.plan.fromBank > 0n ||
        swapMeta?.funding)
    ) {
      const simulated = await connection.simulateTransaction(tx, {
        sigVerify: false,
        replaceRecentBlockhash: true,
      });
      if (simulated.value.err) {
        const error = Error(
          "Unable to prepare this transaction. Refresh the quote or try a smaller amount. No funds were moved."
        );
        error.logs = simulated.value.logs;
        throw error;
      }
    }
    if (swapMeta) {
      swap.consume(body.quoteId, owner);
    }
    if (sendMeta) spend.consume(body.spendQuoteId);
    return {
      review: swapMeta?.review,
      funding:
        swapMeta?.funding || (sendMeta ? spend.view(sendMeta.plan) : undefined),
      expiresAt: swapMeta?.expiresAt || sendMeta?.expiresAt,
      version: 0,
      transaction: Buffer.from(serialized).toString("base64"),
      lookupTable: table.key.toBase58(),
      serializedBytes: serialized.length,
      ...latest,
    };
  }
  const latest = await connection.getLatestBlockhash();
  const tx = new Transaction({ feePayer: owner, ...latest }).add(
    ...instructions
  );
  return {
    version: "legacy",
    transaction: tx
      .serialize({ requireAllSignatures: false, verifySignatures: false })
      .toString("base64"),
    ...latest,
  };
}
async function activity(owner) {
  const lists = await Promise.all(
    [
      owner,
      ...Object.values(EARN_TOKENS).map((t) =>
        ata(new PublicKey(t.mint), owner)
      ),
    ].map((a) => connection.getSignaturesForAddress(a, { limit: 12 }))
  );
  const unique = [
    ...new Map(lists.flat().map((x) => [x.signature, x])).values(),
  ]
    .sort((a, b) => b.slot - a.slot)
    .slice(0, 12);
  return Promise.all(
    unique.map(async (info) => {
      const tx = await connection.getTransaction(info.signature, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
      });
      if (!tx?.meta)
        return {
          signature: info.signature,
          label: "Transaction",
          status: info.err ? "Failed" : "Confirmed",
          slot: info.slot,
        };
      const keys = tx.transaction.message.getAccountKeys({
        accountKeysFromLookups: tx.meta.loadedAddresses,
      });
      let ownerIndex = -1;
      for (let i = 0; i < keys.length; i++)
        if (keys.get(i).equals(owner)) ownerIndex = i;
      const changes = Object.entries(EARN_TOKENS).map(([symbol, t]) => {
        const balance = (items) =>
          items
            .filter((x) => x.mint === t.mint && x.owner === owner.toBase58())
            .reduce((sum, x) => sum + BigInt(x.uiTokenAmount.amount), 0n);
        return {
          symbol,
          decimals: t.decimals,
          delta:
            balance(tx.meta.postTokenBalances || []) -
            balance(tx.meta.preTokenBalances || []),
        };
      });
      const changed = changes.find((t) => t.delta !== 0n),
        tokenChange = changed?.delta || 0n;
      const solChange =
        ownerIndex >= 0
          ? (tx.meta.postBalances[ownerIndex] -
              tx.meta.preBalances[ownerIndex] +
              (ownerIndex === 0 ? tx.meta.fee : 0)) /
            1e9
          : 0;
      const logs = (tx.meta.logMessages || []).join(" ").toLowerCase();
      let label =
        tokenChange > 0n
          ? `Received ${changed.symbol}`
          : tokenChange < 0n
          ? `Sent ${changed.symbol}`
          : solChange > 0
          ? "Received SOL"
          : solChange < 0
          ? "Sent SOL"
          : "Transaction";
      if (/instruction: depositto(jupiter|save|wasabi)/.test(logs))
        label = "Earn deposit";
      if (/instruction: withdrawfrom(jupiter|save|wasabi)/.test(logs))
        label = "Earn withdrawal";
      if (
        tx.transaction.message.staticAccountKeys?.some(
          (k) => k.toBase58() === "routeUGWgWzqBWFcrCfv8tritsqukccJPu3q5GPP3xS"
        )
      )
        label = "Swap";
      if (logs.includes("instruction: initsmartwallet"))
        label = "Smart wallet created";
      if (logs.includes("instruction: updaterate"))
        label = "Jupiter rate updated";
      return {
        signature: info.signature,
        label,
        status: tx.meta.err ? "Failed" : "Confirmed",
        slot: info.slot,
        time: info.blockTime,
        amount:
          tokenChange !== 0n
            ? Number(tokenChange) / 10 ** changed.decimals
            : solChange,
        asset: tokenChange !== 0n ? changed.symbol : "SOL",
        fee: tx.meta.fee / 1e9,
      };
    })
  );
}
let botHealth = { at: 0, ready: false };
async function botReady() {
  if (Date.now() - botHealth.at < 3000) return botHealth.ready;
  try {
    const r = await fetch(
      `http://127.0.0.1:${process.env.BUNNY_BOT_PORT || 18788}/health`,
      { signal: AbortSignal.timeout(1500) }
    );
    const h = await r.json();
    botHealth = {
      at: Date.now(),
      ready: r.ok && h.service === "bunny-bot" && h.ready === true,
    };
  } catch {
    botHealth = { at: Date.now(), ready: false };
  }
  return botHealth.ready;
}
// Compatibility bridge: the balance scanner is now the independent bunny-bot service.
async function botRequest(route, body) {
  const response = await fetch(
    `http://127.0.0.1:${process.env.BUNNY_BOT_PORT || 18788}${route}`,
    {
      ...(body
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
      signal: AbortSignal.timeout(20000),
    }
  );
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Bot service unavailable");
  return data;
}
async function botWallet(owner, asset) {
  if (!Object.hasOwn(EARN_TOKENS, asset)) throw Error("Unsupported bot token");
  const state = await cachedSnapshot(owner),
    token = EARN_TOKENS[asset];
  const [amountUnits, solLamports] = await Promise.all([
    amount(ata(new PublicKey(token.mint), owner)),
    connection.getBalance(owner),
  ]);
  const bankAmountUnits = await amount(
    ata(new PublicKey(token.mint), new PublicKey(state.bank), true)
  );
  return {
    owner: owner.toBase58(),
    asset,
    decimals: token.decimals,
    amountUnits: amountUnits.toString(),
    bankAmountUnits: bankAmountUnits.toString(),
    agent: state.earn.agent,
    solLamports,
    mode: state.earn.mode,
    pendingSwitch: state.earn.pendingSwitch,
    positionProtocol: state.positions?.[asset]?.protocol || null,
    markets: Object.fromEntries(
      Object.keys(protocolIds).map((id) => [
        id,
        state.markets?.[`${id}:${asset}`] || {
          available: false,
          reason: "Market unavailable",
        },
      ])
    ),
  };
}
let savedManaged = [];
try {
  savedManaged = JSON.parse(
    await fs.readFile(path.join(root, "managed-registrations.json"), "utf8")
  );
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
let managedSave = Promise.resolve();
const managed = createManagedRegistry({
  agent: admin.publicKey.toBase58(),
  programId: program.programId.toBase58(),
  initial: savedManaged,
  persist: (records) => {
    const snapshot = JSON.stringify(records, null, 2);
    managedSave = managedSave
      .catch(() => {})
      .then(async () => {
        const file = path.join(root, "managed-registrations.json");
        await fs.writeFile(file + ".tmp", snapshot);
        await fs.rename(file + ".tmp", file);
      });
    return managedSave;
  },
  readState: async (owner, symbol) => {
    snapshots.delete(owner);
    return botWallet(new PublicKey(owner), symbol);
  },
  confirmAgent: async (owner, enable) => {
    const user = new PublicKey(owner),
      smart = pda("SMART_WALLET", user);
    const wallet = await program.account.smartWallet.fetch(smart);
    const target = enable ? admin.publicKey : user;
    if (wallet.agent.equals(target) && !wallet.pendingSwitchAgent) return;
    if (!wallet.pendingSwitchAgent)
      throw Error("Wallet owner must request the agent change first");
    if (enable && !wallet.agent.equals(user))
      throw Error("Unexpected current agent");
    if (!enable && !wallet.agent.equals(admin.publicKey))
      throw Error("Unexpected current agent");
    await adminSend(
      await program.methods
        .switchAgent()
        .accountsStrict({
          config,
          smartWallet: smart,
          user,
          bot: admin.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .instruction()
    );
    snapshots.delete(owner);
  },
  deposit: async (owner, symbol, protocol, n) => {
    const m = await earnAdapters.resolve(
      new PublicKey(owner),
      symbol,
      protocol
    );
    const k = { ...m.known, agent: admin.publicKey };
    if (protocol === "save")
      throw Error("Managed Save is not enabled yet; choose Jupiter or Wasabi");
    const suffix = protocol === "jupiter" ? "Jupiter" : "Wasabi";
    const feeConfig = k.feeConfig;
    if (!(await connection.getAccountInfo(feeConfig)))
      await adminSend(
        await program.methods["update" + suffix + "FeeConfig"](
          bn(500),
          bn(1000)
        )
          .accountsStrict({
            config,
            feeConfig,
            authority: admin.publicKey,
            systemProgram: SystemProgram.programId,
          })
          .instruction()
      );
    if (!(await connection.getAccountInfo(k.allowedToken)))
      await adminSend(
        await program.methods["add" + suffix + "AllowedToken"]()
          .accountsStrict({
            config,
            allowedToken: k.allowedToken,
            authority: admin.publicKey,
            tokenMint: m.mint,
            systemProgram: SystemProgram.programId,
          })
          .instruction()
      );
    await adminSend(
      createAta(admin.publicKey, k.feeWalletTokenAta, admin.publicKey, m.mint)
    );
    await adminSend(
      createAta(
        admin.publicKey,
        m.receiptAta,
        m.bank,
        m.receipt,
        m.receiptProgram
      )
    );
    const method = "depositTo" + suffix,
      fields = program.idl.instructions.find((x) => x.name === method).accounts;
    const ix = await program.methods[method](bn(n))
      .accountsStrict(
        Object.fromEntries(fields.map((f) => [f.name, k[f.name]]))
      )
      .instruction();
    const signature = await adminSend(ix);
    snapshots.delete(owner);
    return { signature };
  },
});
let paymaster = null;
if (sponsoredEnabled) {
  const sponsor = Keypair.fromSecretKey(
    Uint8Array.from(
      JSON.parse(
        await fs.readFile(path.join(root, "paymaster-keypair.json"), "utf8")
      )
    )
  );
  paymaster = await createPaymaster({
    connection,
    program,
    sponsor,
    admin,
    adminSend,
    tokens: EARN_TOKENS,
    build: (body) =>
      body.action === "fundedAction"
        ? fundedActions.build(
            {
              owner: body.owner,
              planId: body.planId,
              approvalHash: body.approvalHash,
            },
            { sponsored: true }
          )
        : build(body, { sponsored: true }),
    onSettled: (r) =>
      r.fundedPlan
        ? fundedActions.settleSponsored(r.fundedPlan, r.signature, r.status)
        : null,
    onSubmitted: (r, sig) =>
      r.fundedPlan ? fundedActions.bindSponsored(r.fundedPlan, sig) : null,
    rentAccounts: (ix, owner) => bankDemo.rentAccounts(ix, owner),
    onCancelled: (r) =>
      r.fundedPlan ? fundedActions.cancelSponsored(r.fundedPlan) : null,
    earnAdapters,
    readState: (owner) => snapshot(owner),
    storePath: path.join(root, "paymaster-quotes.json"),
  });
}
const server = http.createServer(async (req, res) => {
  res.setHeader("content-type", "application/json");
  try {
    const origin = req.headers.origin;
    const configuredIds = (process.env.BUNNY_EXTENSION_IDS || "")
      .split(",")
      .filter(Boolean);
    if (configuredIds.some((id) => !/^([a-p]{32})$/.test(id)))
      throw Error("Invalid configured extension ID");
    const allowedOrigins = [
      ...configuredIds.map((id) => "chrome-extension://" + id),
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:5174",
      "http://localhost:5174",
      "chrome-extension://hdonpiokihplfdedbicafmcpeipomijg",
      "chrome-extension://hbobbdeecfbkeonfpgfbmnjjkjogcacm",
    ];
    if (origin && !allowedOrigins.includes(origin))
      throw Error("Origin denied");
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.end();
      return;
    }
    const url = new URL(req.url, "http://localhost");
    let result;
    if (req.method === "GET" && url.pathname === "/bank/config")
      result = bankDemo.config();
    else if (req.method === "GET" && url.pathname === "/bank/state")
      result = await bankDemo.state(
        new PublicKey(url.searchParams.get("owner"))
      );
    else if (req.method === "GET" && url.pathname === "/paymaster/config")
      result = paymaster ? paymaster.config() : { enabled: false };
    else if (req.method === "GET" && url.pathname.startsWith("/paymaster/")) {
      if (!paymaster) throw Error("Paymaster disabled");
      result = await paymaster.status(url.pathname.slice("/paymaster/".length));
    } else if (req.method === "GET" && url.pathname.startsWith("/actions/"))
      result = await fundedActions.status(
        url.pathname.slice("/actions/".length)
      );
    else if (req.method === "GET" && url.pathname === "/managed/config")
      result = { ...managed.config(), protocols: ["jupiter", "wasabi"] };
    else if (req.method === "GET" && url.pathname === "/managed/status")
      result = managed.status(url.searchParams.get("owner"));
    else if (req.method === "GET" && url.pathname === "/health") {
      await connection.getSlot();
      result = {
        service: "bunny-wallet-api",
        ready: true,
        network: "local-surfpool",
        programId: program.programId.toBase58(),
      };
    } else if (req.method === "GET" && url.pathname === "/bot-wallet")
      result = await botWallet(
        new PublicKey(url.searchParams.get("owner")),
        url.searchParams.get("asset")
      );
    else if (req.method === "GET" && url.pathname === "/bot")
      result = await botRequest(
        `/bot?owner=${encodeURIComponent(url.searchParams.get("owner") || "")}`
      );
    else if (req.method === "GET" && url.pathname === "/state")
      result = await cachedSnapshot(
        new PublicKey(url.searchParams.get("owner"))
      );
    else if (req.method === "GET" && url.pathname === "/activity")
      result = await activity(new PublicKey(url.searchParams.get("owner")));
    else if (req.method === "POST") {
      if (!String(req.headers["content-type"]).startsWith("application/json"))
        throw Error("JSON required");
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 20000) throw Error("Body too large");
      }
      const body = JSON.parse(raw);
      if (url.pathname === "/paymaster/prepare") {
        if (!paymaster) throw Error("Paymaster disabled");
        result = await paymaster.prepare(body);
      } else if (url.pathname === "/paymaster/draft") {
        if (!paymaster) throw Error("Paymaster disabled");
        result = await paymaster.draft(body);
      } else if (url.pathname === "/paymaster/quote") {
        if (!paymaster) throw Error("Paymaster disabled");
        result = await paymaster.quote(body);
      } else if (url.pathname === "/paymaster/cancel") {
        if (!paymaster) throw Error("Paymaster disabled");
        result = await paymaster.cancel(body.quoteId);
      } else if (url.pathname === "/paymaster/submit") {
        if (!paymaster) throw Error("Paymaster disabled");
        result = await paymaster.submit(body);
        snapshots.clear();
      } else if (url.pathname === "/actions/preview")
        result = await fundedActions.preview(body);
      else if (url.pathname === "/actions/cancel")
        result = await fundedActions.cancel(body);
      else if (url.pathname === "/actions/build")
        result = await fundedActions.build(body);
      else if (url.pathname === "/actions/submit") {
        result = await fundedActions.submit(body);
        snapshots.clear();
      } else if (url.pathname === "/spend/preview")
        result = await spend.preview(body);
      else if (url.pathname === "/swap/quote") result = await swap.quote(body);
      else if (url.pathname === "/managed/challenge")
        result = managed.challenge(body);
      else if (url.pathname === "/managed/approve")
        result = await managed.approve(body);
      else if (url.pathname === "/bot") result = await botRequest("/bot", body);
      else if (url.pathname === "/fund") {
        const owner = new PublicKey(body.owner);
        const balance = await amount(ata(mint, owner));
        const next = balance + 1000000000n;
        if (next > BigInt(Number.MAX_SAFE_INTEGER))
          throw Error("Test balance is too large");
        const sig = await connection.requestAirdrop(owner, 5e9);
        const confirmed = await connection.confirmTransaction(sig, "confirmed");
        if (confirmed.value.err) throw Error("SOL faucet failed");
        await cheat("surfnet_setTokenAccount", [
          owner.toBase58(),
          mint.toBase58(),
          { amount: Number(next) },
        ]);
        const usdt = new PublicKey(EARN_TOKENS.USDT.mint),
          wsol = new PublicKey(EARN_TOKENS.WSOL.mint),
          wrapped = ata(wsol, owner);
        const usdtNext = (await amount(ata(usdt, owner))) + 1000000000n;
        if (usdtNext > BigInt(Number.MAX_SAFE_INTEGER))
          throw Error("Test balance is too large");
        await cheat("surfnet_setTokenAccount", [
          owner.toBase58(),
          usdt.toBase58(),
          { amount: Number(usdtNext) },
        ]);
        await adminSend(createAta(admin.publicKey, wrapped, owner, wsol));
        await adminSend(
          SystemProgram.transfer({
            fromPubkey: admin.publicKey,
            toPubkey: wrapped,
            lamports: 1000000000n,
          })
        );
        await adminSend(createSyncNativeInstruction(wrapped));
        result = {
          ...(await snapshot(owner)),
          faucet: {
            signature: sig,
            solAdded: 5,
            usdcAdded: 1000,
            usdtAdded: 1000,
            wsolAdded: 1,
          },
        };
      } else if (url.pathname === "/build") result = await build(body);
      else if (url.pathname === "/submit") {
        const sig = await connection.sendRawTransaction(
          Buffer.from(body.transaction, "base64")
        );
        const r = await connection.confirmTransaction(
          {
            signature: sig,
            blockhash: body.blockhash,
            lastValidBlockHeight: body.lastValidBlockHeight,
          },
          "confirmed"
        );
        if (r.value.err) throw Error(JSON.stringify(r.value.err));
        snapshots.clear();
        result = { signature: sig };
      } else if (url.pathname === "/advance") {
        if (![1, 7, 30].includes(body.days))
          throw Error("Choose 1, 7, or 30 days");
        const before = await clock();
        await cheat("surfnet_timeTravel", [
          { absoluteTimestamp: (before + body.days * 86400) * 1000 },
        ]);
        result = { before, after: await clock() };
      } else throw Error("Unknown endpoint");
    } else throw Error("Unknown endpoint");
    res.end(JSON.stringify(result));
  } catch (e) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: e.message, code: e.code, logs: e.logs }));
  }
});
server.listen(Number(process.env.SURFPOOL_API_PORT || 18787), "127.0.0.1", () =>
  console.log(
    `Bunny Surfpool API http://127.0.0.1:${
      process.env.SURFPOOL_API_PORT || 18787
    }; RPC ${rpc}; program ${program.programId}`
  )
);
