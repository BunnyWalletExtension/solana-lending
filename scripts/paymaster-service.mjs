// Local-only token-paid fee sponsorship. Only transactions built by our registry
// are eligible. The treasury key never signs client-provided instruction bytes.
import fs from "node:fs/promises";
import { randomUUID, createHash, createPublicKey, verify } from "node:crypto";
import bs58 from "bs58";
import {
  PublicKey,
  SystemProgram,
  SystemInstruction,
  Transaction,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
  AddressLookupTableProgram,
  SYSVAR_CLOCK_PUBKEY,
  SYSVAR_SLOT_HASHES_PUBKEY,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  ACCOUNT_SIZE,
  TOKEN_2022_PROGRAM_ID,
  getMint,
  getAccountLen,
  getExtensionTypes,
  getAccountTypeOfMintType,
  ExtensionType,
  getAssociatedTokenAddressSync as ata,
  createAssociatedTokenAccountIdempotentInstruction as createAta,
  createTransferInstruction,
  getAccount,
} from "@solana/spl-token";
import { spendPlan } from "./spend-logic.mjs";
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const units = (s) => {
  if (
    typeof s !== "string" ||
    !/^\d{1,20}$/.test(s) ||
    BigInt(s) > 18446744073709551615n
  )
    throw Error("Invalid fee amount");
  return BigInt(s);
};
const clone = (ix) =>
  new TransactionInstruction({
    programId: ix.programId,
    keys: ix.keys.map((k) => ({ ...k })),
    data: Buffer.from(ix.data),
  });
const verifyOwner = (owner, message, signature) =>
  verify(
    null,
    Buffer.from(message),
    createPublicKey({
      key: Buffer.concat([
        Buffer.from("302a300506032b6570032100", "hex"),
        owner.toBuffer(),
      ]),
      format: "der",
      type: "spki",
    }),
    Buffer.from(signature)
  );
export function quoteTokenUnits(lamports, asset, solUsdMicros = 150000000n) {
  if (
    !["USDC", "USDT", "WSOL"].includes(asset) ||
    lamports < 0n ||
    solUsdMicros <= 0n
  )
    throw Error("Unsupported fee pricing");
  return asset === "WSOL"
    ? lamports
    : (lamports * solUsdMicros + 999999999n) / 1000000000n;
}
export async function createPaymaster({
  connection: c,
  program,
  sponsor,
  tokens,
  admin,
  adminSend,
  build,
  earnAdapters,
  readState,
  storePath,
  onSubmitted = async () => {},
  onCancelled = async () => {},
  onSettled = async () => {},
  rentAccounts = async () => [],
  clock = Date.now,
  solUsdMicros = 150000000n,
  maxCostLamports = 50000000n,
  dailyBudgetLamports = 500000000n,
}) {
  if (!["127.0.0.1", "localhost"].includes(new URL(c.rpcEndpoint).hostname))
    throw Error("Paymaster is restricted to local Surfpool");
  if (sponsor.publicKey.equals(program.provider.wallet.publicKey))
    throw Error(
      "Use a separate paymaster treasury, not the program administrator"
    );
  const genesis = await c.getGenesisHash(),
    network = {
      rpc: c.rpcEndpoint,
      genesis,
      programId: program.programId.toBase58(),
    },
    records = new Map(),
    jobs = new Map(),
    preparing = new Set(),
    rates = new Map();
  let writeQueue = Promise.resolve();
  const pda = (seed, owner, ...more) =>
    PublicKey.findProgramAddressSync(
      [Buffer.from(seed), owner.toBuffer(), ...more.map((k) => k.toBuffer())],
      program.programId
    )[0];
  async function save() {
    if (!storePath) return;
    const data = JSON.stringify({ network, records: [...records.values()] });
    writeQueue = writeQueue
      .catch(() => {})
      .then(async () => {
        await fs.writeFile(storePath + ".tmp", data, { mode: 0o600 });
        await fs.rename(storePath + ".tmp", storePath);
      });
    return writeQueue;
  }
  if (storePath) {
    try {
      const old = JSON.parse(await fs.readFile(storePath, "utf8"));
      if (JSON.stringify(old.network) === JSON.stringify(network))
        for (const r of old.records) {
          if (r.status === "QUOTING" && !r.signature) {
            r.status = "DRAFT";
            delete r.transaction;
            delete r.messageHash;
          }
          records.set(r.id, r);
        }
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
  }
  const publicConfig = () => ({
    enabled: true,
    network: "local-surfpool",
    sponsor: sponsor.publicKey.toBase58(),
    assets: Object.keys(tokens),
    pricing: { source: "local-fixture", solUsdMicros: String(solUsdMicros) },
    maxCostLamports: String(maxCostLamports),
  });
  const view = (r) => ({
    id: r.id,
    owner: r.owner,
    status: r.status,
    expiresAt: r.expiresAt,
    sponsor: sponsor.publicKey.toBase58(),
    feeAsset: r.feeAsset,
    feeUnits: r.feeUnits,
    networkFeeLamports: r.networkFeeLamports,
    rentLamports: r.rentLamports,
    pricing: publicConfig().pricing,
    signature: r.signature || null,
    request: r.request,
    revision: r.revision || 0,
    summary: r.summary,
    hardExpiresAt: r.hardExpiresAt,
    feeFunding: r.feeFunding,
    fundedAction: r.fundedPlan?.review,
    transaction: r.transaction,
    blockhash: r.blockhash,
    lastValidBlockHeight: r.lastValidBlockHeight,
    version: 0,
    messageHash: r.messageHash,
    network: "local-surfpool",
  });
  function active(r) {
    if (r.status === "CANCELLED") return false;
    return (
      (!r.signature && clock() < (r.hardExpiresAt || r.expiresAt)) ||
      (r.signature &&
        !["CONFIRMED", "FAILED", "EXPIRED_UNRESOLVED"].includes(r.status))
    );
  }
  function admission(owner) {
    const now = clock(),
      history = (rates.get(owner) || []).filter((x) => now - x < 60000);
    if (history.length >= 12)
      throw Error("Paymaster quote rate limit; retry in one minute");
    rates.set(owner, [...history, now]);
    for (const r of records.values())
      if (r.owner === owner && active(r))
        throw Error("Another paymaster quote is pending");
    for (const [id, r] of records)
      if (!active(r) && now - r.expiresAt > 86400000) records.delete(id);
    if (records.size >= 200) throw Error("Paymaster quote capacity exceeded");
  }
  async function accountAmount(address) {
    try {
      return (await getAccount(c, address)).amount;
    } catch (e) {
      if (e.name === "TokenAccountNotFoundError") return 0n;
      throw e;
    }
  }
  // Treasury receive accounts are provisioned outside customer transactions.
  for (const token of Object.values(tokens)) {
    const mint = new PublicKey(token.mint),
      dest = ata(mint, sponsor.publicKey);
    if (!(await c.getAccountInfo(dest))) {
      const latest = await c.getLatestBlockhash(),
        tx = new Transaction({ ...latest, feePayer: sponsor.publicKey }).add(
          createAta(sponsor.publicKey, dest, sponsor.publicKey, mint)
        );
      tx.sign(sponsor);
      const sig = await c.sendRawTransaction(tx.serialize());
      await c.confirmTransaction({ signature: sig, ...latest }, "confirmed");
    }
  }
  async function decompile(b) {
    const bytes = Buffer.from(b.transaction, "base64");
    if (b.version === 0) {
      const tx = VersionedTransaction.deserialize(bytes),
        tables = await Promise.all(
          tx.message.addressTableLookups.map(async (l) => {
            const t = (await c.getAddressLookupTable(l.accountKey)).value;
            if (!t) throw Error("Missing action lookup table");
            return t;
          })
        );
      return {
        instructions: TransactionMessage.decompile(tx.message, {
          addressLookupTableAccounts: tables,
        }).instructions,
        tables,
      };
    }
    return { instructions: Transaction.from(bytes).instructions, tables: [] };
  }
  function named(ix) {
    if (!ix.programId.equals(program.programId)) return null;
    return program.coder.instruction.decode(ix.data);
  }
  function field(ix, name) {
    const d = named(ix),
      spec = d && program.idl.instructions.find((i) => i.name === d.name),
      index = spec?.accounts.findIndex((a) => a.name === name);
    return index >= 0 ? ix.keys[index]?.pubkey : null;
  }
  async function sponsorRent(owner, raw) {
    const ixs = raw.map(clone),
      seen = new Set();
    let direct = 0n,
      advance = 0n;
    const rent = (n) => c.getMinimumBalanceForRentExemption(n);
    for (const ix of ixs) {
      if (
        ix.programId.equals(ASSOCIATED_TOKEN_PROGRAM_ID) &&
        ix.keys[0].pubkey.equals(owner)
      ) {
        if (ix.data.length !== 1 || ix.data[0] !== 1)
          throw Error(
            "Only idempotent token account creation can be sponsored"
          );
        ix.keys[0] = {
          pubkey: sponsor.publicKey,
          isSigner: true,
          isWritable: true,
        };
        const key = ix.keys[1].pubkey.toBase58();
        if (!seen.has(key) && !(await c.getAccountInfo(ix.keys[1].pubkey))) {
          const tp = ix.keys[5].pubkey;
          let size = ACCOUNT_SIZE;
          if (tp.equals(TOKEN_2022_PROGRAM_ID)) {
            const mint = await getMint(c, ix.keys[3].pubkey, "confirmed", tp);
            size = getAccountLen([
              ...new Set([
                ...getExtensionTypes(mint.tlvData).map(
                  getAccountTypeOfMintType
                ),
                ExtensionType.ImmutableOwner,
              ]),
            ]);
          }
          direct += BigInt(await rent(size));
        }
        seen.add(key);
      } else if (ix.programId.equals(SystemProgram.programId)) {
        const kind = SystemInstruction.decodeInstructionType(ix);
        if (kind === "CreateWithSeed" || kind === "Create") {
          const d =
            kind === "CreateWithSeed"
              ? SystemInstruction.decodeCreateWithSeed(ix)
              : SystemInstruction.decodeCreateAccount(ix);
          if (d.fromPubkey.equals(owner)) {
            const key = d.newAccountPubkey.toBase58();
            if (!seen.has(key) && !(await c.getAccountInfo(d.newAccountPubkey)))
              advance += BigInt(await rent(Number(d.space)));
            seen.add(key);
          }
        }
      } else {
        const d = named(ix);
        const wanted =
          d?.name === "initSmartWallet"
            ? [
                ["smartWallet", 74],
                ["bankSmartWallet", 0],
              ]
            : d?.name.startsWith("depositTo")
            ? [["positionInfo", 56]]
            : [];
        for (const [name, size] of wanted) {
          const address = field(ix, name);
          if (!address) throw Error("Unrecognized rent account");
          const key = address.toBase58();
          if (!seen.has(key) && !(await c.getAccountInfo(address)))
            advance += BigInt(await rent(size));
          seen.add(key);
        }
      }
    }
    for (const ix of ixs)
      for (const { address, size } of await rentAccounts(ix, owner)) {
        const key = address.toBase58();
        if (!seen.has(key) && !(await c.getAccountInfo(address)))
          advance += BigInt(await rent(size));
        seen.add(key);
      }
    return {
      instructions: [
        ...(advance
          ? [
              SystemProgram.transfer({
                fromPubkey: sponsor.publicKey,
                toPubkey: owner,
                lamports: advance,
              }),
            ]
          : []),
        ...ixs,
      ],
      rent: direct + advance,
    };
  }
  async function compile(owner, ixs, tables, latest) {
    const message = new TransactionMessage({
        payerKey: sponsor.publicKey,
        recentBlockhash: latest.blockhash,
        instructions: ixs,
      }).compileToV0Message(tables),
      tx = new VersionedTransaction(message);
    if (
      message.header.numRequiredSignatures !== 2 ||
      !message.staticAccountKeys[1].equals(owner)
    )
      throw Error("Paymaster permits exactly treasury and owner signers");
    let packetBytes;
    try {
      packetBytes = tx.serialize().length;
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      packetBytes = Infinity;
    }
    if (packetBytes > 1232) {
      if (!admin || !adminSend)
        throw Error(
          "Sponsored atomic action exceeds packet limit; no funds moved"
        );
      let table = tables.find((t) =>
        t.state.authority?.equals(admin.publicKey)
      );
      if (!table) {
        const hashes = await c.getAccountInfo(SYSVAR_SLOT_HASHES_PUBKEY);
        let created;
        for (
          let i = 0;
          i < Math.min(Number(hashes.data.readBigUInt64LE(0)), 128);
          i++
        ) {
          const pair = AddressLookupTableProgram.createLookupTable({
            authority: admin.publicKey,
            payer: admin.publicKey,
            recentSlot: Number(hashes.data.readBigUInt64LE(8 + i * 40)),
          });
          if (await c.getAccountInfo(pair[1])) continue;
          await adminSend(pair[0]);
          created = pair[1];
          break;
        }
        if (!created) throw Error("No recent ALT slot available");
        table = (await c.getAddressLookupTable(created)).value;
        tables.push(table);
      }
      const existing = new Set(
          tables.flatMap((t) => t.state.addresses.map(String))
        ),
        missing = new Map();
      for (const ix of ixs)
        for (const k of [{ pubkey: ix.programId, isSigner: false }, ...ix.keys])
          if (!k.isSigner && !existing.has(String(k.pubkey)))
            missing.set(String(k.pubkey), k.pubkey);
      if (table.state.addresses.length + missing.size > 256 || !missing.size)
        throw Error("Sponsored action exceeds atomic limits");
      const keys = [...missing.values()];
      for (let i = 0; i < keys.length; i += 20)
        await adminSend(
          AddressLookupTableProgram.extendLookupTable({
            lookupTable: table.key,
            authority: admin.publicKey,
            payer: admin.publicKey,
            addresses: keys.slice(i, i + 20),
          })
        );
      const updated = (await c.getAddressLookupTable(table.key)).value;
      tables[tables.indexOf(table)] = updated;
      for (let i = 0; i < 100; i++) {
        if (
          Number(
            (await c.getAccountInfo(SYSVAR_CLOCK_PUBKEY)).data.readBigUInt64LE(
              0
            )
          ) > updated.state.lastExtendedSlot
        )
          break;
        await new Promise((r) => setTimeout(r, 100));
      }
      return compile(owner, ixs, tables, latest);
    }
    return tx;
  }
  async function simulate(tx, addresses = []) {
    const s = await c.simulateTransaction(tx, {
      sigVerify: false,
      replaceRecentBlockhash: true,
      ...(addresses.length
        ? { accounts: { encoding: "base64", addresses: addresses.map(String) } }
        : {}),
    });
    if (s.value.err) {
      const e = Error("Sponsored action simulation failed; no funds moved");
      e.logs = s.value.logs;
      e.details = s.value.err;
      throw e;
    }
    return s.value;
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
          { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
        ])
        .instruction(),
    ];
  }
  // Add only the fee shortfall. Merge it into an existing redemption so a
  // same-mint Earn position is never redeemed twice in the same transaction.
  async function funding(owner, asset, shortfall, original, request) {
    const ixs = original.map(clone),
      mint = new PublicKey(tokens[asset].mint),
      bank = pda("BANK_SMART_WALLET", owner),
      bankAta = ata(mint, bank, true),
      userAta = ata(mint, owner);
    if (!shortfall) return ixs;
    if (request.action === "fundAllManaged") {
      const ix = ixs.find(
        (x) =>
          x.programId.equals(TOKEN_PROGRAM_ID) &&
          x.data[0] === 3 &&
          x.keys[0].pubkey.equals(userAta) &&
          x.keys[1].pubkey.equals(bankAta)
      );
      if (ix) {
        const n = ix.data.readBigUInt64LE(1);
        if (n < shortfall) throw Error("Insufficient token fee balance");
        ix.data.writeBigUInt64LE(n - shortfall, 1);
        ixs.feeFunding = { reservedFromWallet: String(shortfall) };
        return ixs;
      }
    }
    const withdraw = ixs.find(
      (ix) =>
        named(ix)?.name.startsWith("withdrawFrom") &&
        field(ix, "tokenMint")?.equals(mint)
    );
    if (withdraw) {
      const n = withdraw.data.readBigUInt64LE(8),
        release = ixs.find((ix) => {
          const d = named(ix);
          return (
            d?.name === "executeInstruction" &&
            d.data.programId.equals(TOKEN_PROGRAM_ID) &&
            d.data.data[0] === 3 &&
            d.data.account[0].pubkey.equals(bankAta) &&
            d.data.account[1].pubkey.equals(userAta) &&
            Buffer.from(d.data.data).readBigUInt64LE(1) === n
          );
        });
      if (!release) throw Error("Cannot bind Earn fee to its existing release");
      withdraw.data.writeBigUInt64LE(n + shortfall, 8);
      const d = named(release),
        data = Buffer.from(d.data.data);
      data.writeBigUInt64LE(n + shortfall, 1);
      d.data.data = data;
      release.data = program.coder.instruction.encode(d.name, d.data);
      ixs.feeFunding = {
        fromEarn: String(shortfall),
        mergedWithAction: true,
        maxAdditionalEarnFee: "0",
      };
      return ixs;
    }
    const s = await readState(owner),
      h = s.holdings[asset],
      p = s.positions[asset],
      fee = s.earn.fees[p?.protocol],
      bps = p?.protocol
        ? s.earn.mode === "simple"
          ? fee?.simpleBps
          : fee?.proBps
        : 0;
    let outgoing = 0n;
    for (const ix of ixs) {
      const d = named(ix);
      if (
        d?.name === "executeInstruction" &&
        d.data.programId.equals(TOKEN_PROGRAM_ID) &&
        d.data.data[0] === 3 &&
        d.data.account[0]?.pubkey.equals(bankAta)
      )
        outgoing += Buffer.from(d.data.data).readBigUInt64LE(1);
    }
    const availableBank = BigInt(h.smartWalletUnits) - outgoing;
    if (availableBank < 0n) throw Error("Bank allocation changed");
    const earned = BigInt(h.earnUnits),
      plan = spendPlan(
        {
          wallet: 0n,
          bank: availableBank,
          earned,
          principal: earned - BigInt(h.unrealizedProfitUnits),
          feeBps: bps || 0,
        },
        shortfall
      ),
      prefix = [];
    if (plan.fromBank)
      prefix.push(...(await bankTransfer(owner, asset, plan.fromBank)));
    if (plan.fromEarn) {
      if (!p?.protocol) throw Error("No Earn source for token fee");
      const deadline =
        Number(
          (
            await c.getAccountInfo(
              new PublicKey("SysvarC1ock11111111111111111111111111111111")
            )
          ).data.readBigUInt64LE(0)
        ) + 150;
      prefix.push(
        ...(await earnAdapters.build(
          owner,
          asset,
          p.protocol,
          "withdraw",
          plan.fromEarn,
          {
            minReceived: String((earned * 9990n) / 10000n),
            maxFee: String(plan.fee + earned / 10000n + 1n),
            expectedShares: p.shares,
            expectedPrincipal: String(earned - BigInt(h.unrealizedProfitUnits)),
            expectedFeeBps: String(bps),
            deadlineSlot: String(deadline),
          }
        ))
      );
    }
    const funded = [...prefix, ...ixs];
    funded.feeFunding = {
      fromBank: String(plan.fromBank),
      fromEarn: String(plan.fromEarn),
      maxAdditionalEarnFee: String(
        plan.fromEarn ? plan.fee + earned / 10000n + 1n : 0n
      ),
      protocol: p?.protocol || null,
    };
    return funded;
  }
  async function reconcile(r) {
    const s = (
      await c.getSignatureStatuses([r.signature], {
        searchTransactionHistory: true,
      })
    ).value[0];
    r.status = s?.err
      ? "FAILED"
      : s && ["confirmed", "finalized"].includes(s.confirmationStatus)
      ? "CONFIRMED"
      : (await c.getBlockHeight("confirmed")) > r.lastValidBlockHeight
      ? "EXPIRED_UNRESOLVED"
      : "UNKNOWN";
    await save();
    await onSettled(r);
    return view(r);
  }

  function validatePrepare(body) {
    if (
      !body ||
      Object.keys(body).some(
        (k) => !["owner", "request", "feeAsset", "maxFeeUnits"].includes(k)
      )
    )
      throw Error("Invalid paymaster request");
    if (typeof body.owner !== "string") throw Error("Owner is required");
    const owner = new PublicKey(body.owner);
    if (
      !PublicKey.isOnCurve(owner.toBytes()) ||
      owner.equals(sponsor.publicKey)
    )
      throw Error("Invalid owner");
    if (!Object.hasOwn(tokens, body.feeAsset) || !units(body.maxFeeUnits))
      throw Error("Choose a supported fee token and a positive cap");
    if (
      !body.request ||
      Object.keys(body.request).some(
        (k) =>
          ![
            "action",
            "asset",
            "protocol",
            "amount",
            "to",
            "spendQuoteId",
            "quoteId",
            "planId",
            "approvalHash",
          ].includes(k)
      ) ||
      ![
        "setup",
        "send",
        "deposit",
        "withdraw",
        "refresh",
        "delegate",
        "reclaim",
        "fundManaged",
        "fundAllManaged",
        "swap",
        "fundedAction",
        "bankDeposit",
        "bankWithdraw",
      ].includes(body.request.action)
    )
      throw Error("Unsupported sponsored action");
    return owner;
  }
  function actionSummary(request, built, owner, ixs = []) {
    const summary = {
      action: request.action,
      asset: request.asset || null,
      amount: request.amount || null,
      to: request.to || null,
      protocol: request.protocol || null,
      funding: built.funding || null,
      trade: built.review || null,
      assets: [],
      programs: [...new Set(ixs.map((ix) => ix.programId.toBase58()))],
    };
    if (request.action === "fundAllManaged")
      for (const [asset, t] of Object.entries(tokens)) {
        const mint = new PublicKey(t.mint),
          source = ata(mint, owner);
        let n = 0n;
        for (const ix of ixs)
          if (
            ix.programId.equals(TOKEN_PROGRAM_ID) &&
            ix.data.length === 9 &&
            ix.data[0] === 3 &&
            ix.keys[0].pubkey.equals(source) &&
            ix.keys[1].pubkey.equals(
              ata(mint, pda("BANK_SMART_WALLET", owner), true)
            )
          )
            n += ix.data.readBigUInt64LE(1);
        if (n > 0n)
          summary.assets.push({
            asset,
            units: String(n),
            decimals: t.decimals,
          });
      }
    return summary;
  }
  async function createDraft(body) {
    const normalized = { ...body, feeAsset: "USDC", maxFeeUnits: "5000000" };
    if (Object.keys(body).some((k) => !["owner", "request"].includes(k)))
      throw Error("Invalid action draft");
    const owner = validatePrepare(normalized);
    if (preparing.has(body.owner))
      throw Error("Paymaster preparation already pending");
    admission(body.owner);
    preparing.add(body.owner);
    try {
      const built = await build({ ...body.request, owner: body.owner }),
        hardExpiresAt = Math.min(clock() + 120000, built.expiresAt || Infinity);
      if (hardExpiresAt <= clock()) throw Error("Action review expired");
      const r = {
        id: randomUUID(),
        owner: body.owner,
        request: body.request,
        base: built,
        status: "DRAFT",
        hardExpiresAt,
        expiresAt: hardExpiresAt,
        revision: 0,
        fundedPlan: built.fundedPlan,
        summary: actionSummary(body.request, built, owner),
      };
      records.set(r.id, r);
      await save();
      return view(r);
    } finally {
      preparing.delete(body.owner);
    }
  }
  async function quoteDraft(body) {
    if (
      !body ||
      Object.keys(body).some(
        (k) => !["quoteId", "feeAsset", "maxFeeUnits"].includes(k)
      )
    )
      throw Error("Invalid fee quote");
    const record = records.get(body.quoteId);
    if (!record?.base || record.signature || record.status === "CANCELLED")
      throw Error("Action draft is unavailable");
    if (record.status === "QUOTING")
      throw Error("Fee update is already in progress");
    if (clock() >= record.hardExpiresAt)
      throw Error("Action review expired; review the action again");
    body = { ...body, owner: record.owner, request: record.request };
    const owner = validatePrepare({
      owner: body.owner,
      request: body.request,
      feeAsset: body.feeAsset,
      maxFeeUnits: body.maxFeeUnits,
    });
    record.status = "QUOTING";
    const revision = ++record.revision;
    delete record.transaction;
    delete record.messageHash;
    await save();
    try {
      const built = record.base,
        { instructions: baseInstructions, tables } = await decompile(built),
        latest = {
          blockhash: built.blockhash,
          lastValidBlockHeight: built.lastValidBlockHeight,
        },
        feeMint = new PublicKey(tokens[body.feeAsset].mint),
        source = ata(feeMint, owner),
        treasury = ata(feeMint, sponsor.publicKey),
        original = [
          ...baseInstructions,
          createAta(owner, source, owner, feeMint),
        ],
        first = await sponsorRent(owner, original);
      let initial,
        discoveredRent = 0n;
      for (let attempt = 0; attempt < 8; attempt++) {
        const extra = discoveredRent
            ? [
                SystemProgram.transfer({
                  fromPubkey: sponsor.publicKey,
                  toPubkey: owner,
                  lamports: discoveredRent,
                }),
              ]
            : [],
          probe = await compile(
            owner,
            [
              ...extra,
              ...first.instructions,
              createTransferInstruction(source, treasury, owner, 0n),
            ],
            tables,
            latest
          );
        try {
          initial = await simulate(probe, [source]);
          break;
        } catch (e) {
          const logs = (e.logs || []).join("\n"),
            match = logs.match(
              /Transfer: insufficient lamports (\d+), need (\d+)/
            );
          if (
            body.request.action !== "swap" ||
            !logs.includes(
              "Program routeUGWgWzqBWFcrCfv8tritsqukccJPu3q5GPP3xS invoke"
            ) ||
            !logs.includes("Program log: Create") ||
            !logs.includes(
              "Program ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL invoke"
            ) ||
            !match
          )
            throw e;
          const shortfall = BigInt(match[2]) - BigInt(match[1]);
          if (
            shortfall <= 0n ||
            shortfall > 10000000n ||
            discoveredRent + shortfall > maxCostLamports
          )
            throw e;
          discoveredRent += shortfall;
        }
      }
      if (!initial) throw Error("CPI account rent discovery exceeded policy");
      const info = initial.accounts?.[0],
        post = info
          ? Buffer.from(info.data[0], "base64").readBigUInt64LE(64)
          : 0n;
      let charge = 1n,
        final,
        cost,
        networkFee,
        rental,
        feeFunding,
        finalInstructions;
      for (let i = 0; i < 5; i++) {
        const amended = await funding(
            owner,
            body.feeAsset,
            charge > post ? charge - post : 0n,
            original,
            body.request
          ),
          r = await sponsorRent(owner, amended),
          pay = createTransferInstruction(source, treasury, owner, charge),
          tx = await compile(
            owner,
            [
              ...(discoveredRent
                ? [
                    SystemProgram.transfer({
                      fromPubkey: sponsor.publicKey,
                      toPubkey: owner,
                      lamports: discoveredRent,
                    }),
                  ]
                : []),
              ...r.instructions,
              pay,
            ],
            tables,
            latest
          ),
          f = (await c.getFeeForMessage(tx.message)).value;
        if (f === null) throw Error("Cannot price sponsored network fee");
        feeFunding = amended.feeFunding || { fromPostActionWallet: true };
        networkFee = BigInt(f);
        rental = r.rent + discoveredRent;
        cost = networkFee + rental;
        if (cost > maxCostLamports)
          throw Error("Sponsored SOL cost exceeds treasury policy");
        const next = quoteTokenUnits(cost, body.feeAsset, solUsdMicros);
        if (next > units(body.maxFeeUnits))
          throw Error("Token fee exceeds your approved cap");
        if (next === charge) {
          await simulate(tx);
          final = tx;
          finalInstructions = [
            ...(discoveredRent
              ? [
                  SystemProgram.transfer({
                    fromPubkey: sponsor.publicKey,
                    toPubkey: owner,
                    lamports: discoveredRent,
                  }),
                ]
              : []),
            ...r.instructions,
            pay,
          ];
          break;
        }
        charge = next;
      }
      if (!final) throw Error("Could not converge token fee quote");
      if (BigInt(await c.getBalance(sponsor.publicKey)) < cost + 10000000n)
        throw Error("Paymaster treasury needs SOL");
      const expiresAt = Math.min(clock() + 45000, record.hardExpiresAt);
      if (expiresAt <= clock()) throw Error("Action review expired");
      const updates = {
        owner: body.owner,
        status: "QUOTED",
        feeAsset: body.feeAsset,
        feeUnits: String(charge),
        maxFeeUnits: body.maxFeeUnits,
        networkFeeLamports: String(networkFee),
        rentLamports: String(rental),
        feeFunding,
        costLamports: String(cost),
        expiresAt,
        ...latest,
        transaction: Buffer.from(final.serialize()).toString("base64"),
        messageHash: digest(final.message.serialize()),
        request: body.request,
        fundedPlan: built.fundedPlan,
      };
      if (record.status === "CANCELLED" || record.revision !== revision)
        throw Error("Fee draft changed or cancelled");
      Object.assign(record, updates, {
        summary: actionSummary(record.request, built, owner, finalInstructions),
      });
      await save();
      return view(record);
    } catch (e) {
      if (record.status !== "CANCELLED" && !record.signature) {
        record.status = "DRAFT";
        record.error = e.message;
        record.expiresAt = record.hardExpiresAt;
        await save();
      }
      throw e;
    }
  }

  return {
    config: publicConfig,
    draft: createDraft,
    quote: quoteDraft,
    async prepare(body) {
      validatePrepare(body);
      const draft = await createDraft({
        owner: body.owner,
        request: body.request,
      });
      try {
        return await quoteDraft({
          quoteId: draft.id,
          feeAsset: body.feeAsset,
          maxFeeUnits: body.maxFeeUnits,
        });
      } catch (e) {
        const r = records.get(draft.id);
        if (r && !r.signature) {
          r.status = "CANCELLED";
          await onCancelled(r);
          await save();
        }
        throw e;
      }
    },
    async submit(body) {
      if (
        !body ||
        Object.keys(body).some((k) => !["quoteId", "transaction"].includes(k))
      )
        throw Error("Invalid paymaster submission");
      const r = records.get(body.quoteId);
      if (r?.status === "CANCELLED") throw Error("Paymaster quote cancelled");
      if (!r) throw Error("Unknown paymaster quote");
      if (!r.signature && (r.status !== "QUOTED" || !r.transaction))
        throw Error("Review the current fee quote before signing");
      if (
        typeof body.transaction !== "string" ||
        body.transaction.length > 1800
      )
        throw Error("Invalid owner transaction");
      const tx = VersionedTransaction.deserialize(
        Buffer.from(body.transaction, "base64")
      );
      if (digest(tx.message.serialize()) !== r.messageHash)
        throw Error("Transaction differs from approved paymaster quote");
      if (
        tx.signatures.length !== 2 ||
        !verifyOwner(
          new PublicKey(r.owner),
          tx.message.serialize(),
          tx.signatures[1]
        )
      )
        throw Error("Invalid owner signature");
      if (jobs.has(r.id)) return jobs.get(r.id);
      if (r.signature) return reconcile(r);
      const reviewedRevision = r.revision,
        reviewedHash = r.messageHash;
      if (
        clock() >= r.expiresAt ||
        !(await c.isBlockhashValid(r.blockhash).then((x) => x.value))
      )
        throw Error("Paymaster quote expired");
      if (jobs.has(r.id)) return jobs.get(r.id);
      if (r.signature) return reconcile(r);
      if (
        r.status !== "QUOTED" ||
        r.revision !== reviewedRevision ||
        r.messageHash !== reviewedHash ||
        clock() >= r.expiresAt
      )
        throw Error("Fee review changed or cancelled before submission");
      // No await between checking/reserving the treasury daily budget and adding
      // this quote to the submission lock. Failed broadcasts retain the reservation.
      const today = Math.floor(clock() / 86400000),
        spent = [...records.values()]
          .filter((x) => x.budgetDay === today)
          .reduce((n, x) => n + BigInt(x.costLamports), 0n);
      if (spent + BigInt(r.costLamports) > dailyBudgetLamports)
        throw Error("Paymaster daily budget exhausted");
      tx.sign([sponsor]);
      r.signature = bs58.encode(tx.signatures[0]);
      r.status = "SUBMITTED";
      r.budgetDay = today;
      const job = (async () => {
        try {
          await save();
          await onSubmitted(r, r.signature);
          await c.sendRawTransaction(tx.serialize());
          const s = await c.confirmTransaction(
            {
              signature: r.signature,
              blockhash: r.blockhash,
              lastValidBlockHeight: r.lastValidBlockHeight,
            },
            "confirmed"
          );
          r.status = s.value.err ? "FAILED" : "CONFIRMED";
          await save();
          await onSettled(r);
          return view(r);
        } catch (e) {
          r.status = e.name === "SendTransactionError" ? "FAILED" : "UNKNOWN";
          r.error = e.message;
          await save();
          if (r.status === "FAILED") await onSettled(r);
          throw e;
        } finally {
          jobs.delete(r.id);
        }
      })();
      jobs.set(r.id, job);
      return job;
    },
    async cancel(id) {
      const r = records.get(id);
      if (!r || r.signature) throw Error("Cannot cancel a submitted quote");
      r.status = "CANCELLED";
      await onCancelled(r);
      await save();
      return { id: r.id, status: r.status };
    },
    async status(id) {
      const r = records.get(id);
      if (!r) throw Error("Unknown paymaster quote");
      return r.signature && !jobs.has(r.id) ? reconcile(r) : view(r);
    },
  };
}
