import assert from "node:assert/strict";
import { sign, createPrivateKey } from "node:crypto";
import fs from "node:fs/promises";
import {
  Keypair,
  Connection,
  VersionedTransaction,
  PublicKey,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  getAccount,
  getAssociatedTokenAddressSync as ata,
  createAssociatedTokenAccountIdempotentInstruction as createAta,
  createSyncNativeInstruction,
} from "@solana/spl-token";
const c = new Connection("http://127.0.0.1:19999", "confirmed"),
  base = "http://127.0.0.1:18897",
  k = Keypair.fromSecretKey(
    Uint8Array.from(
      JSON.parse(await fs.readFile("disposable-paymaster-owner.json"))
    )
  ),
  owner = k.publicKey.toBase58(),
  recipient = Keypair.generate().publicKey,
  report = { owner, checks: [] },
  mints = {
    USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
    WSOL: "So11111111111111111111111111111111111111112",
  };
await fs.mkdir("paymaster-evidence/transactions", { recursive: true });
await fs.writeFile(
  "disposable-paymaster-owner.json",
  JSON.stringify([...k.secretKey]),
  { mode: 0o600 }
);
async function api(p, body) {
  const r = await fetch(base + p, {
      ...(body
        ? {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
      signal: AbortSignal.timeout(180000),
    }),
    d = await r.json();
  if (!r.ok) {
    const e = Error(d.error);
    e.logs = d.logs;
    throw e;
  }
  return d;
}
async function cheat(method, params) {
  const r = await fetch(c.rpcEndpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  }).then((r) => r.json());
  if (r.error) throw Error(JSON.stringify(r.error));
  return r.result;
}
const balance = async (symbol, address = k.publicKey) =>
  (await getAccount(c, ata(new PublicKey(mints[symbol]), address))).amount;
async function quote(
  request,
  feeAsset = "USDC",
  maxFeeUnits = feeAsset === "WSOL" ? "50000000" : "5000000"
) {
  return api("/paymaster/prepare", { owner, request, feeAsset, maxFeeUnits });
}
async function send(q) {
  const t = VersionedTransaction.deserialize(
    Buffer.from(q.transaction, "base64")
  );
  t.sign([k]);
  const body = {
    quoteId: q.id,
    transaction: Buffer.from(t.serialize()).toString("base64"),
  };
  const [a, b] = await Promise.all([
    api("/paymaster/submit", body),
    api("/paymaster/submit", body),
  ]);
  assert.equal(a.signature, b.signature);
  assert.equal(a.status, "CONFIRMED");
  assert.equal((await api("/paymaster/submit", body)).signature, a.signature);
  const raw = await c.getTransaction(a.signature, {
    maxSupportedTransactionVersion: 0,
  });
  assert.equal(raw.meta.err, null);
  assert.equal(
    raw.transaction.message.staticAccountKeys[0].toBase58(),
    q.sponsor
  );
  await fs.writeFile(
    "paymaster-evidence/transactions/" + a.signature + ".json",
    JSON.stringify(raw, null, 2)
  );
  return { signature: a.signature, quote: q, networkFee: raw.meta.fee };
}
async function check(name, fn) {
  try {
    const details = await fn();
    report.checks.push({ name, status: "PASS", details });
    console.log("PASS", name);
    return details;
  } catch (e) {
    console.log("FAIL", name, e.message);
    report.checks.push({
      name,
      status: "FAIL",
      error: e.message,
      logs: e.logs,
    });
  } finally {
    await fs.writeFile(
      "paymaster-evidence/follow-up.json",
      JSON.stringify(report, null, 2)
    );
  }
}
await check("send all native SOL without keeping a fee reserve", async () => {
  const admin = Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(await fs.readFile("test-payer.json")))
  );
  await sendAndConfirmTransaction(
    c,
    new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: admin.publicKey,
        toPubkey: k.publicKey,
        lamports: 1000000,
      })
    ),
    [admin]
  );
  const before = await c.getBalance(k.publicKey),
    p = await api("/spend/preview", {
      owner,
      asset: "SOL",
      amount: String(before / 1e9),
      to: recipient.toBase58(),
    }),
    q = await quote(
      {
        action: "send",
        asset: "SOL",
        amount: String(before / 1e9),
        to: recipient.toBase58(),
        spendQuoteId: p.id,
      },
      "USDT"
    ),
    r = await send(q);
  assert.equal(await c.getBalance(k.publicKey), 0);
  assert.equal(await c.getBalance(recipient), before);
  return r;
});
await check(
  "cancelled fee quote cannot submit and releases the wallet lease",
  async () => {
    const q = await quote(
      { action: "refresh", asset: "USDC", protocol: "jupiter" },
      "USDT"
    );
    await api("/paymaster/cancel", { quoteId: q.id });
    const tx = VersionedTransaction.deserialize(
      Buffer.from(q.transaction, "base64")
    );
    tx.sign([k]);
    await assert.rejects(
      () =>
        api("/paymaster/submit", {
          quoteId: q.id,
          transaction: Buffer.from(tx.serialize()).toString("base64"),
        }),
      /cancelled/
    );
    const next = await quote(
      { action: "refresh", asset: "USDC", protocol: "jupiter" },
      "USDT"
    );
    assert.notEqual(next.id, q.id);
    await api("/paymaster/cancel", { quoteId: next.id });
    return { cancelled: q.id, next: next.id };
  }
);
if (report.checks.some((x) => x.status === "FAIL")) process.exitCode = 1;
