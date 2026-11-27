import fs from "node:fs/promises";
import { randomUUID, createHash, verify, createPublicKey } from "node:crypto";
import bs58 from "bs58";
import {
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionMessage,
  VersionedTransaction,
  AddressLookupTableProgram,
  ComputeBudgetProgram,
  SYSVAR_CLOCK_PUBKEY,
  SYSVAR_SLOT_HASHES_PUBKEY,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  ACCOUNT_SIZE,
  getAssociatedTokenAddressSync as ata,
  createAssociatedTokenAccountIdempotentInstruction as createAta,
  createTransferInstruction,
  createInitializeAccount3Instruction,
  createCloseAccountInstruction,
  createSyncNativeInstruction,
  getAccount,
} from "@solana/spl-token";
import {
  planMultiFunding,
  assertMultiFundingUnchanged,
  fundingUnits,
} from "./multi-funding-logic.mjs";
import { createFundedTargets } from "./funded-action-targets.mjs";
const hash = (v) =>
  createHash("sha256")
    .update(typeof v === "string" ? v : JSON.stringify(v))
    .digest("hex");
const strict = (o, keys) => {
  if (
    !o ||
    typeof o !== "object" ||
    Array.isArray(o) ||
    Object.keys(o).some((k) => !keys.includes(k))
  )
    throw Error("Unexpected action request field");
};
const terminal = new Set([
  "CONFIRMED",
  "FAILED",
  "EXPIRED",
  "EXPIRED_UNRESOLVED",
]);
export async function createMultiFundingService({
  connection: c,
  program,
  earnAdapters,
  readState,
  tokens,
  bank,
  admin,
  adminSend,
  storePath,
  clock = Date.now,
  nativeFeeReserveLamports = "20000000",
}) {
  if (!["localhost", "127.0.0.1"].includes(new URL(c.rpcEndpoint).hostname))
    throw Error("Local funding service only");
  const targets = createFundedTargets({ connection: c, tokens, bank }),
    records = new Map(),
    building = new Map(),
    submitting = new Map(),
    reservedAlts = new Set();
  let persistQueue = Promise.resolve(),
    nonce = 8000;
  const genesisHash = await c.getGenesisHash();
  const { BN } = await import("@coral-xyz/anchor");
  const pda = (seed, owner) =>
    PublicKey.findProgramAddressSync(
      [Buffer.from(seed), owner.toBuffer()],
      program.programId
    )[0];
  async function save() {
    if (!storePath) return;
    const data = JSON.stringify([...records.values()]);
    persistQueue = persistQueue
      .catch(() => {})
      .then(async () => {
        await fs.writeFile(storePath + ".tmp", data, { mode: 0o600 });
        await fs.rename(storePath + ".tmp", storePath);
      });
    return persistQueue;
  }
  if (storePath) {
    try {
      const old = JSON.parse(await fs.readFile(storePath, "utf8"));
      for (const r of old)
        if (
          r.network?.genesisHash === genesisHash &&
          r.network.programId === program.programId.toBase58() &&
          r.network.rpc === c.rpcEndpoint
        )
          records.set(r.id, r);
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
  }
  function expire(r) {
    if (!r.signature && !terminal.has(r.status) && clock() >= r.expiresAt)
      r.status = "EXPIRED";
    return r;
  }
  function ownerFree(owner, except) {
    for (const r of records.values())
      if (
        r.owner === owner &&
        r.id !== except &&
        !terminal.has(expire(r).status)
      )
        throw Object.assign(
          Error("Another funded action for this wallet is pending"),
          { code: "FUNDING_BUSY" }
        );
  }
  function get(id, owner) {
    const r = records.get(id);
    if (!r || (owner && r.owner !== owner)) throw Error("Unknown action plan");
    return expire(r);
  }
  async function slot() {
    return Number(
      (await c.getAccountInfo(SYSVAR_CLOCK_PUBKEY)).data.readBigUInt64LE(0)
    );
  }
  async function fundingState(owner) {
    const s = await readState(owner),
      assets = {};
    for (const asset of ["USDC", "USDT", "WSOL"]) {
      const h = s.holdings[asset],
        position = s.positions[asset],
        protocol = position?.protocol || null,
        fee = protocol ? s.earn.fees[protocol] : null;
      const gross = fundingUnits(h.earnUnits),
        principal = gross - BigInt(h.unrealizedProfitUnits);
      const a = {
        wallet: h.availableUnits,
        bank: h.smartWalletUnits,
        earned: h.earnUnits,
        principal: String(principal),
        shares: position?.shares || "0",
        protocol,
        sourceId: protocol
          ? pda("POSITION_INFO", owner).toBase58() + ":" + asset
          : null,
        feeBps: protocol
          ? s.earn.mode === "simple"
            ? fee?.simpleBps
            : fee?.proBps
          : 0,
        redeemable: true,
      };
      if (gross > 0n) {
        if (
          !protocol ||
          !fee ||
          !s.smartWalletReady ||
          !s.markets?.[protocol + ":" + asset]?.available
        )
          a.redeemable = false;
        else {
          const m = await earnAdapters.resolve(owner, asset, protocol);
          a.sourceId = m.position.toBase58();
          let liquidity;
          if (protocol === "save")
            liquidity = BigInt(m.reserve.liquidityAvailableAmount.toString());
          else liquidity = (await getAccount(c, m.known.vault)).amount;
          if (liquidity < gross) a.redeemable = false;
        }
      }
      assets[asset] = a;
    }
    return { assets, nativeLamports: String(s.solLamports), state: s };
  }
  function view(r) {
    return {
      id: r.id,
      owner: r.owner,
      status: r.status,
      expiresAt: r.expiresAt,
      deadlineSlot: r.deadlineSlot,
      network: r.network,
      action: r.action,
      funding: r.plan,
      approvalHash: r.approvalHash,
      signature: r.signature || null,
      atomic: true,
    };
  }
  async function bankTransfer(owner, asset, n) {
    const mint = new PublicKey(tokens[asset].mint),
      bank = pda("BANK_SMART_WALLET", owner),
      smart = pda("SMART_WALLET", owner),
      dest = ata(mint, owner),
      ix = createTransferInstruction(ata(mint, bank, true), dest, bank, n);
    return [
      createAta(owner, dest, owner, mint),
      await program.methods
        .executeInstruction(ix.programId, ix.keys, ix.data)
        .accountsStrict({ smartWallet: smart, user: owner })
        .remainingAccounts([
          ...ix.keys.map((k) => ({
            ...k,
            isSigner: k.pubkey.equals(bank) ? false : k.isSigner,
          })),
          { pubkey: ix.programId, isSigner: false, isWritable: false },
        ])
        .instruction(),
    ];
  }
  async function instructions(r) {
    const owner = new PublicKey(r.owner),
      ixs = [
        await program.methods
          .checkFundingDeadline(new BN(r.deadlineSlot))
          .accountsStrict({ owner })
          .instruction(),
      ];
    for (const [asset, a] of Object.entries(r.plan.allocated))
      if (fundingUnits(a.fromBank) > 0n)
        ixs.push(...(await bankTransfer(owner, asset, BigInt(a.fromBank))));
    for (const x of r.plan.redemptions) {
      const limits = {
        minReceived: x.minReceived,
        maxFee: x.maxFee,
        expectedShares: x.expectedShares,
        expectedPrincipal: x.expectedPrincipal,
        expectedFeeBps: x.expectedFeeBps,
        deadlineSlot: String(r.deadlineSlot),
      };
      ixs.push(
        ...(await earnAdapters.build(
          owner,
          x.asset,
          x.protocol,
          "withdraw",
          BigInt(x.releaseUnits),
          limits
        ))
      );
    }
    const mint = new PublicKey(tokens.WSOL.mint),
      wrapped = ata(mint, owner),
      rent = await c.getMinimumBalanceForRentExemption(ACCOUNT_SIZE);
    let temporaryRent = 0;
    const wrap = BigInt(r.plan.conversions.wrapUnits),
      unwrap = BigInt(r.plan.conversions.unwrapUnits);
    if (wrap)
      ixs.push(
        createAta(owner, wrapped, owner, mint),
        SystemProgram.transfer({
          fromPubkey: owner,
          toPubkey: wrapped,
          lamports: wrap,
        }),
        createSyncNativeInstruction(wrapped)
      );
    if (unwrap) {
      const temp = await PublicKey.createWithSeed(
        owner,
        r.nativeSeed,
        TOKEN_PROGRAM_ID
      );
      ixs.push(
        SystemProgram.createAccountWithSeed({
          fromPubkey: owner,
          newAccountPubkey: temp,
          basePubkey: owner,
          seed: r.nativeSeed,
          lamports: rent,
          space: ACCOUNT_SIZE,
          programId: TOKEN_PROGRAM_ID,
        }),
        createInitializeAccount3Instruction(temp, mint, owner),
        createTransferInstruction(wrapped, temp, owner, unwrap),
        createCloseAccountInstruction(temp, owner, owner)
      );
      temporaryRent = rent;
    }
    ixs.push(...(await targets.instructions(owner, r.action)));
    const seen = new Set(),
      dedup = [];
    for (const ix of ixs) {
      if (
        ix.programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID) &&
        ix.data.length === 1 &&
        ix.data[0] === 1
      ) {
        const key = ix.keys.map((k) => k.pubkey.toBase58()).join(":");
        if (seen.has(key)) continue;
        seen.add(key);
      }
      dedup.push(ix);
    }
    return { ixs: dedup, temporaryRent, rent };
  }
  async function compile(r, ixs) {
    let table;
    if (r.lookupTable)
      table = (await c.getAddressLookupTable(new PublicKey(r.lookupTable)))
        .value;
    if (!table) {
      const hashes = await c.getAccountInfo(SYSVAR_SLOT_HASHES_PUBKEY);
      let create, address;
      const count = Math.min(Number(hashes.data.readBigUInt64LE(0)), 128);
      for (let i = 0; i < count; i++) {
        const recentSlot = Number(hashes.data.readBigUInt64LE(8 + i * 40));
        const pair = AddressLookupTableProgram.createLookupTable({
          authority: admin.publicKey,
          payer: admin.publicKey,
          recentSlot,
        });
        const key = pair[1].toBase58();
        if (reservedAlts.has(key)) continue;
        reservedAlts.add(key);
        if (await c.getAccountInfo(pair[1])) continue;
        [create, address] = pair;
        break;
      }
      if (!address)
        throw Error("No unused recent slot available for lookup table");
      await adminSend(create);
      const unique = new Map();
      for (const ix of ixs)
        for (const k of [{ pubkey: ix.programId, isSigner: false }, ...ix.keys])
          if (!k.isSigner) unique.set(k.pubkey.toBase58(), k.pubkey);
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
      table = (await c.getAddressLookupTable(address)).value;
      if (!table) throw Error("Lookup table unavailable");
      for (let i = 0; i < 100; i++) {
        if ((await slot()) > table.state.lastExtendedSlot) break;
        await new Promise((res) => setTimeout(res, 100));
      }
      if ((await slot()) <= table.state.lastExtendedSlot)
        throw Error("Lookup table is not usable yet");
      r.lookupTable = address.toBase58();
      await save();
    }
    const latest = await c.getLatestBlockhash(),
      message = new TransactionMessage({
        payerKey: new PublicKey(r.owner),
        recentBlockhash: latest.blockhash,
        instructions: ixs,
      }).compileToV0Message([table]);
    if (message.header.numRequiredSignatures !== 1)
      throw Error("Unsupported action signer count");
    const tx = new VersionedTransaction(message);
    if (tx.serialize().length > 1232)
      throw Object.assign(
        Error("Atomic transaction exceeds packet limit; no withdrawals sent"),
        { code: "ATOMIC_LIMIT_EXCEEDED" }
      );
    return { tx, latest };
  }
  async function buildRecord(r, sponsored = false) {
    if (r.status === "EXPIRED") throw Error("Action review expired");
    if (r.built) {
      if (clock() >= r.built.expiresAt)
        throw Error("Built transaction expired; create a new review");
      return r.built;
    }
    if (r.signature) throw Error("Action already signed or submitted");
    const current = await fundingState(new PublicKey(r.owner)),
      fresh = planMultiFunding({
        inputs: r.action.inputs,
        assets: current.assets,
        nativeLamports: current.nativeLamports,
        feeAndRentBudgetLamports: r.plan.native.reserveLamports,
      });
    assertMultiFundingUnchanged(r.plan, fresh);
    const { ixs, temporaryRent, rent } = await instructions(r),
      all = [
        ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 }),
        ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1000 }),
        ...ixs,
      ];
    const { tx, latest } = await compile(r, all),
      fee = (await c.getFeeForMessage(tx.message)).value;
    if (fee === null) throw Error("Cannot estimate network fee");
    const atas = [
      ...new Map(
        ixs
          .filter((ix) => ix.programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID))
          .map((ix) => [ix.keys[1].pubkey.toBase58(), ix.keys[1].pubkey])
      ).values(),
    ];
    const infos = atas.length ? await c.getMultipleAccountsInfo(atas) : [];
    const budget = BigInt(
      fee + temporaryRent + infos.filter((x) => !x).length * rent
    );
    if (!sponsored && budget > BigInt(r.plan.native.reserveLamports))
      throw Error("Upfront fee and rent exceed approved budget");
    const outputs = r.action.outputs || [],
      before = await Promise.all(
        outputs.map(async (x) => {
          try {
            return (await getAccount(c, new PublicKey(x.account))).amount;
          } catch (e) {
            if (e.name === "TokenAccountNotFoundError") return 0n;
            throw e;
          }
        })
      );
    const sim = sponsored
      ? { value: { unitsConsumed: null, err: null } }
      : await c.simulateTransaction(tx, {
          sigVerify: false,
          replaceRecentBlockhash: true,
          ...(outputs.length
            ? {
                accounts: {
                  encoding: "base64",
                  addresses: outputs.map((x) => x.account),
                },
              }
            : {}),
        });
    if (sim.value.err) {
      const e = Error("Atomic action simulation failed; no funds moved");
      e.logs = sim.value.logs;
      e.details = sim.value.err;
      throw e;
    }
    for (let i = 0; !sponsored && i < outputs.length; i++) {
      const info = sim.value.accounts?.[i];
      if (!info || info.owner !== TOKEN_PROGRAM_ID.toBase58())
        throw Error("Unexpected simulated output account");
      const amount = Buffer.from(info.data[0], "base64").readBigUInt64LE(64);
      if (amount - before[i] < fundingUnits(outputs[i].minimumUnits))
        throw Error("Simulated output below approved minimum");
    }
    if (clock() >= r.expiresAt || (await slot()) > r.deadlineSlot)
      throw Error("Action review expired while preparing transaction");
    r.built = {
      version: 0,
      transaction: Buffer.from(tx.serialize()).toString("base64"),
      messageHash: hash(Buffer.from(tx.message.serialize()).toString("base64")),
      lookupTable: r.lookupTable,
      serializedBytes: tx.serialize().length,
      computeUnits: sim.value.unitsConsumed,
      upfrontBudgetUsedLamports: String(budget),
      expiresAt: Math.min(r.expiresAt, clock() + 45000),
      ...latest,
    };
    r.status = "BUILT";
    await save();
    return r.built;
  }
  async function reconcile(r) {
    if (!r.signature) return view(expire(r));
    const status = (
      await c.getSignatureStatuses([r.signature], {
        searchTransactionHistory: true,
      })
    ).value[0];
    if (status?.err) r.status = "FAILED";
    else if (
      status &&
      ["confirmed", "finalized"].includes(status.confirmationStatus)
    )
      r.status = "CONFIRMED";
    else if (
      (await c.getBlockHeight("confirmed")) > r.built.lastValidBlockHeight
    )
      r.status = "EXPIRED_UNRESOLVED";
    else r.status = "UNKNOWN";
    await save();
    return view(r);
  }
  return {
    assertOwnerFree(owner) {
      ownerFree(String(owner));
    },
    async preview(body) {
      if (
        !program.methods?.checkFundingDeadline ||
        !program.methods?.withdrawFromJupiterWithLimits ||
        !program.methods?.withdrawFromSaveWithLimits ||
        !program.methods?.withdrawFromWasabiWithLimits
      )
        throw Error("Guarded funding requires a matching program/IDL upgrade");
      strict(body, ["owner", "action"]);
      const owner = new PublicKey(body.owner);
      if (!PublicKey.isOnCurve(owner.toBytes()))
        throw Error("Expected owner wallet");
      ownerFree(owner.toBase58());
      for (const [id, r] of records)
        if (terminal.has(expire(r).status) && clock() - r.expiresAt > 86400000)
          records.delete(id);
      if (records.size >= 200) throw Error("Too many retained action plans");
      const action = await targets.quote(owner, body.action),
        snapshot = await fundingState(owner),
        plan = planMultiFunding({
          inputs: action.inputs,
          assets: snapshot.assets,
          nativeLamports: snapshot.nativeLamports,
          feeAndRentBudgetLamports: nativeFeeReserveLamports,
        }),
        now = clock(),
        r = {
          id: randomUUID(),
          owner: owner.toBase58(),
          action,
          plan,
          createdAt: now,
          expiresAt: now + 120000,
          deadlineSlot: (await slot()) + 300,
          network: {
            genesisHash,
            programId: program.programId.toBase58(),
            rpc: c.rpcEndpoint,
          },
          status: "REVIEWED",
          nativeSeed: randomUUID().replaceAll("-", ""),
        };
      r.approvalHash = hash({
        owner: r.owner,
        action,
        plan,
        deadlineSlot: r.deadlineSlot,
        expiresAt: r.expiresAt,
        network: r.network,
      });
      ownerFree(r.owner);
      records.set(r.id, r);
      await save();
      return view(r);
    },
    async build(body, { sponsored = false } = {}) {
      strict(body, ["owner", "planId", "approvalHash"]);
      if (typeof body.owner !== "string") throw Error("Owner is required");
      const r = get(body.planId, body.owner);
      if (body.approvalHash !== r.approvalHash)
        throw Error("Approval does not match review");
      if (terminal.has(r.status))
        throw Error("Action plan is no longer active");
      if (!building.has(r.id))
        building.set(
          r.id,
          buildRecord(r, sponsored).finally(() => building.delete(r.id))
        );
      return {
        ...(await building.get(r.id)),
        planId: r.id,
        approvalHash: r.approvalHash,
        fundedPlan: {
          id: r.id,
          owner: r.owner,
          approvalHash: r.approvalHash,
          review: { action: r.action, funding: r.plan },
        },
      };
    },
    async cancel(body) {
      strict(body, ["owner", "planId", "approvalHash"]);
      if (typeof body.owner !== "string") throw Error("Owner is required");
      const r = get(body.planId, body.owner);
      if (r.signature || r.approvalHash !== body.approvalHash)
        throw Error("Cannot cancel this action");
      r.status = "EXPIRED";
      await save();
      return view(r);
    },
    async settleSponsored(plan, signature, status) {
      const r = get(plan.id, plan.owner);
      if (r.approvalHash !== plan.approvalHash || r.signature !== signature)
        throw Error("Sponsored settlement does not match action");
      if (["CONFIRMED", "FAILED"].includes(status)) {
        r.status = status;
        await save();
      }
      return view(r);
    },
    async bindSponsored(plan, signature) {
      const r = get(plan.id, plan.owner);
      if (
        r.approvalHash !== plan.approvalHash ||
        (r.signature && r.signature !== signature)
      )
        throw Error("Sponsored action binding changed");
      r.signature = signature;
      r.status = "SUBMITTED";
      await save();
    },
    async cancelSponsored(plan) {
      const r = get(plan.id, plan.owner);
      if (!r.signature) {
        r.status = "EXPIRED";
        await save();
      }
    },
    async submit(body) {
      strict(body, ["planId", "transaction"]);
      const r = get(body.planId);
      if (!r.built) throw Error("Build and review the action first");
      if (
        typeof body.transaction !== "string" ||
        body.transaction.length > 2000
      )
        throw Error("Invalid signed action");
      const tx = VersionedTransaction.deserialize(
        Buffer.from(body.transaction, "base64")
      );
      if (
        hash(Buffer.from(tx.message.serialize()).toString("base64")) !==
        r.built.messageHash
      )
        throw Error("Signed transaction differs from reviewed transaction");
      if (tx.signatures.length !== 1 || tx.signatures[0].every((x) => x === 0))
        throw Error("Action is not signed");
      const publicKey = createPublicKey({
        key: Buffer.concat([
          Buffer.from("302a300506032b6570032100", "hex"),
          new PublicKey(r.owner).toBuffer(),
        ]),
        format: "der",
        type: "spki",
      });
      if (
        !verify(
          null,
          Buffer.from(tx.message.serialize()),
          publicKey,
          Buffer.from(tx.signatures[0])
        )
      )
        throw Error("Invalid owner signature");
      const signature = bs58.encode(tx.signatures[0]);
      if (r.signature && r.signature !== signature)
        throw Error("Action already has a different signature");
      if (r.status === "CONFIRMED") return view(r);
      if (r.signature && !submitting.has(r.id)) return reconcile(r);
      if (submitting.has(r.id)) return submitting.get(r.id);
      if (clock() >= r.built.expiresAt || clock() >= r.expiresAt)
        throw Error("Action expired before submission");
      r.signature = signature;
      r.status = "SUBMITTED";
      const job = (async () => {
        try {
          await save();
          await c.sendRawTransaction(tx.serialize());
          const confirmed = await c.confirmTransaction(
            {
              signature,
              blockhash: r.built.blockhash,
              lastValidBlockHeight: r.built.lastValidBlockHeight,
            },
            "confirmed"
          );
          r.status = confirmed.value.err ? "FAILED" : "CONFIRMED";
          await save();
          return view(r);
        } catch (e) {
          r.status = e.name === "SendTransactionError" ? "FAILED" : "UNKNOWN";
          r.error = e.message;
          await save();
          throw e;
        } finally {
          submitting.delete(r.id);
        }
      })();
      submitting.set(r.id, job);
      return job;
    },
    async status(id) {
      const r = get(id);
      if (submitting.has(r.id)) return view(r);
      return r.signature && !terminal.has(r.status) ? reconcile(r) : view(r);
    },
  };
}
