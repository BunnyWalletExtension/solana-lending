import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import BN from "bn.js";
import * as anchor from "@coral-xyz/anchor";
import {
  Keypair,
  PublicKey,
  Connection,
  VersionedTransaction,
  Transaction,
  TransactionMessage,
  SystemProgram,
} from "@solana/web3.js";
import {
  getAccount,
  getAssociatedTokenAddressSync as ata,
} from "@solana/spl-token";
const c = new Connection("http://127.0.0.1:19999", "confirmed"),
  base = "http://127.0.0.1:18887",
  admin = Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(await fs.readFile("test-payer.json")))
  ),
  program = new anchor.Program(
    JSON.parse(await fs.readFile("target/idl/solana_lending.json")),
    new anchor.AnchorProvider(c, new anchor.Wallet(admin), {
      commitment: "confirmed",
    })
  ),
  pda = (...ss) =>
    PublicKey.findProgramAddressSync(
      ss.map((s) => (typeof s === "string" ? Buffer.from(s) : s.toBuffer())),
      program.programId
    )[0],
  report = { checks: [] };
async function api(path, body) {
  const r = await fetch(base + path, {
    ...(body
      ? {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
    signal: AbortSignal.timeout(240000),
  });
  const d = await r.json();
  if (!r.ok) {
    const e = Error(d.error);
    e.logs = d.logs;
    throw e;
  }
  return d;
}
async function tx(k, action, extra = {}) {
  const b = await api("/build", {
      owner: k.publicKey.toBase58(),
      action,
      ...extra,
    }),
    t =
      b.version === 0
        ? VersionedTransaction.deserialize(Buffer.from(b.transaction, "base64"))
        : Transaction.from(Buffer.from(b.transaction, "base64"));
  b.version === 0 ? t.sign([k]) : t.sign(k);
  return api("/submit", {
    ...b,
    transaction: Buffer.from(t.serialize()).toString("base64"),
  });
}
async function prepare(k, usdc = false) {
  await api("/fund", { owner: k.publicKey.toBase58() });
  await tx(k, "setup");
  if (usdc)
    await tx(k, "deposit", {
      asset: "USDC",
      protocol: "jupiter",
      amount: "1000",
    });
  await tx(k, "deposit", { asset: "WSOL", protocol: "wasabi", amount: "1" });
}
async function plan(k, action) {
  const p = await api("/actions/preview", {
      owner: k.publicKey.toBase58(),
      action,
    }),
    b = await api("/actions/build", {
      owner: k.publicKey.toBase58(),
      planId: p.id,
      approvalHash: p.approvalHash,
    });
  return { p, b };
}
async function submit(k, p, b) {
  const t = VersionedTransaction.deserialize(
    Buffer.from(b.transaction, "base64")
  );
  t.sign([k]);
  const r = await api("/actions/submit", {
    planId: p.id,
    transaction: Buffer.from(t.serialize()).toString("base64"),
  });
  assert.equal(r.status, "CONFIRMED");
  const raw = await c.getTransaction(r.signature, {
    maxSupportedTransactionVersion: 0,
  });
  assert(raw && !raw.meta.err);
  await fs.writeFile(
    "multi-evidence/transactions/" + r.signature + ".json",
    JSON.stringify(raw, null, 2)
  );
  return { ...r, raw };
}
async function check(name, fn) {
  try {
    const details = await fn();
    report.checks.push({ name, status: "PASS", details });
    console.log("PASS", name);
  } catch (e) {
    report.checks.push({
      name,
      status: "FAIL",
      error: e.message,
      logs: e.logs,
    });
    console.log("FAIL", name, e.message.slice(0, 300));
  } finally {
    await fs.writeFile(
      "multi-evidence/negative.json",
      JSON.stringify(report, null, 2)
    );
  }
}
await check(
  "one wSOL Earn withdrawal funds native SOL plus two wSOL consumers",
  async () => {
    const k = Keypair.generate();
    await prepare(k);
    const current = await c.getBalance(k.publicKey);
    await anchor.web3.sendAndConfirmTransaction(
      c,
      new Transaction().add(
        SystemProgram.transfer({
          fromPubkey: k.publicKey,
          toPubkey: admin.publicKey,
          lamports: BigInt(current) - 70005000n,
        })
      ),
      [k]
    );
    const a = Keypair.generate().publicKey,
      b = Keypair.generate().publicKey;
    const { p, b: built } = await plan(k, {
      kind: "batchTransfer",
      transfers: [
        { asset: "SOL", units: "200000000", to: a.toBase58() },
        { asset: "WSOL", units: "100000000", to: a.toBase58() },
        { asset: "WSOL", units: "100000000", to: b.toBase58() },
      ],
    });
    assert.equal(p.funding.redemptions.length, 1);
    assert(BigInt(p.funding.conversions.unwrapUnits) > 0n);
    assert.equal(p.funding.requested.WSOL, "200000000");
    const r = await submit(k, p, built);
    assert.equal(await c.getBalance(a), 200000000);
    const mint = new PublicKey("So11111111111111111111111111111111111111112");
    assert.equal((await getAccount(c, ata(mint, a))).amount, 100000000n);
    assert.equal((await getAccount(c, ata(mint, b))).amount, 100000000n);
    return {
      signature: r.signature,
      funding: p.funding,
      compute: r.raw.meta.computeUnitsConsumed,
    };
  }
);
async function rawFail(k, baseTx, mutate) {
  const t = VersionedTransaction.deserialize(Buffer.from(baseTx, "base64"));
  const tables = await Promise.all(
      t.message.addressTableLookups.map(
        async (l) => (await c.getAddressLookupTable(l.accountKey)).value
      )
    ),
    m = TransactionMessage.decompile(t.message, {
      addressLookupTableAccounts: tables,
    });
  mutate(m);
  const latest = await c.getLatestBlockhash();
  m.recentBlockhash = latest.blockhash;
  const bad = new VersionedTransaction(m.compileToV0Message(tables));
  bad.sign([k]);
  const all = bad.message.getAccountKeys({
      addressLookupTableAccounts: tables,
    }),
    keys = [];
  for (let i = 0; i < all.length; i++)
    if (bad.message.isAccountWritable(i) && !all.get(i).equals(k.publicKey))
      keys.push(all.get(i));
  const fingerprint = (a) =>
    a
      ? {
          owner: a.owner.toBase58(),
          lamports: a.lamports,
          data: createHash("sha256").update(a.data).digest("hex"),
        }
      : null;
  const before = (await c.getMultipleAccountsInfo(keys)).map(fingerprint);
  let logs = [],
    error;
  try {
    await c.sendRawTransaction(bad.serialize(), { skipPreflight: true });
    throw Error("Expected rejection");
  } catch (e) {
    assert.notEqual(e.message, "Expected rejection");
    error = e.message;
    logs = e.logs || e.transactionLogs || [];
    if (!logs.length)
      logs = e.message
        .split("\n")
        .map((x) => x.trim())
        .filter((l) => l.startsWith("Program "));
  }
  const after = (await c.getMultipleAccountsInfo(keys)).map(fingerprint);
  assert.deepEqual(after, before);
  return {
    logs,
    error,
    checkedWritableAccounts: keys.map(String),
    rollback: true,
  };
}
const k = Keypair.generate();
await prepare(k, true);
const lpAction = {
  kind: "raydiumLiquidity",
  poolId: "47hq28mcL7q5GhBg7epyGF2dnuJd4MKFt8QhT7CzYUp4",
  maxAmounts: [
    { asset: "USDC", units: "20000000" },
    { asset: "WSOL", units: "20000000" },
  ],
  slippageBps: 50,
};
const reviewed = await plan(k, lpAction);
await check(
  "final LP failure rolls back both Earn positions and all touched accounts",
  async () => {
    const r = await rawFail(k, reviewed.b.transaction, (m) =>
      m.instructions.at(-1).data.writeBigUInt64LE(0n, 16)
    );
    for (const name of [
      "WithdrawFromJupiterWithLimits",
      "WithdrawFromWasabiWithLimits",
    ])
      assert(
        r.logs.some((l) => l.includes(name)),
        name
      );
    return r;
  }
);
await check(
  "on-chain fee-policy change rejects previously reviewed withdrawal",
  async () => {
    const config = pda("CONFIG"),
      feeConfig = pda("JUPITER_LEND", "FEE_CONFIG");
    await program.methods
      .updateJupiterFeeConfig(new BN(600), new BN(1000))
      .accountsStrict({
        config,
        feeConfig,
        authority: admin.publicKey,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
    try {
      const r = await rawFail(k, reviewed.b.transaction, () => {});
      assert(
        r.error.includes("FundingStateChanged") ||
          r.logs.some((l) => l.includes("FundingStateChanged"))
      );
      return r;
    } finally {
      await program.methods
        .updateJupiterFeeConfig(new BN(500), new BN(1000))
        .accountsStrict({
          config,
          feeConfig,
          authority: admin.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();
    }
  }
);
await check(
  "on-chain minimum redeem prevents overoptimistic source valuation",
  async () => {
    const r = await rawFail(k, reviewed.b.transaction, (m) => {
      const ix = m.instructions.find(
        (i) => i.programId.equals(program.programId) && i.data.length === 64
      );
      assert(ix);
      ix.data.writeBigUInt64LE(18446744073709551615n, 16);
    });
    assert(
      r.logs.some((l) => l.includes("FundingMinimumNotMet")) ||
        r.error.includes("FundingMinimumNotMet")
    );
    return r;
  }
);
await check(
  "deadline guard rejects expired action before any Earn withdrawal",
  async () => {
    const r = await rawFail(k, reviewed.b.transaction, (m) => {
      const ix = m.instructions.find(
        (i) => i.programId.equals(program.programId) && i.data.length === 16
      );
      assert(ix);
      ix.data.writeBigUInt64LE(0n, 8);
    });
    assert(
      r.error.includes("FundingExpired") ||
        r.logs.some((l) => l.includes("FundingExpired"))
    );
    assert(!r.logs.some((l) => l.includes("WithdrawFrom")));
    return r;
  }
);
console.log(report.checks.map((x) => x.name + ": " + x.status).join("\n"));

if (report.checks.some((x) => x.status === "FAIL")) process.exitCode = 1;
