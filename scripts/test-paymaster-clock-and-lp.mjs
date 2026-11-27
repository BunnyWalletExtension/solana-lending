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
      "paymaster-evidence/cpi-clock-and-lp.json",
      JSON.stringify(report, null, 2)
    );
  }
}
await check(
  "bot recovers Jupiter USDT and wSOL deposits after fork Clock alignment",
  async () => {
    let status, state;
    for (let i = 0; i < 15; i++) {
      status = await api("/managed/status?owner=" + owner);
      state = await api("/state?owner=" + owner);
      if (
        state.positions.USDT?.assets > 0 &&
        state.positions.WSOL?.assets > 0 &&
        status.lastSignature
      )
        break;
      await new Promise((r) => setTimeout(r, 3000));
    }
    assert.equal(status.active, true);
    assert.equal(state.earn.botConnected, true);
    assert(status.lastSignature);
    assert(state.positions.USDT?.assets > 0);
    assert(state.positions.WSOL?.assets > 0);
    const raw = await c.getTransaction(status.lastSignature, {
      maxSupportedTransactionVersion: 0,
    });
    await fs.writeFile(
      "paymaster-evidence/transactions/" + status.lastSignature + ".json",
      JSON.stringify(raw, null, 2)
    );
    return { status, positions: state.positions, clock: state.time };
  }
);
await check(
  "zero-SOL multi-Earn action mints Raydium LP and pays fee in USDC",
  async () => {
    const p = await api("/actions/preview", {
        owner,
        action: {
          kind: "raydiumLiquidity",
          poolId: "47hq28mcL7q5GhBg7epyGF2dnuJd4MKFt8QhT7CzYUp4",
          maxAmounts: [
            { asset: "USDC", units: "1000000" },
            { asset: "WSOL", units: "1000000" },
          ],
          slippageBps: 50,
        },
      }),
      q = await quote(
        { action: "fundedAction", planId: p.id, approvalHash: p.approvalHash },
        "USDC"
      ),
      r = await send(q),
      status = await api("/actions/" + p.id);
    assert.equal(status.status, "CONFIRMED");
    assert.equal(status.signature, r.signature);
    assert(
      (await getAccount(c, new PublicKey(p.action.outputs[0].account)))
        .amount >= BigInt(p.action.lpUnits)
    );
    assert.equal(await c.getBalance(k.publicKey), 0);
    return { ...r, review: p };
  }
);

if (report.checks.some((x) => x.status === "FAIL")) process.exitCode = 1;
