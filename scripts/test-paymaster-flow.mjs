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
  k = Keypair.generate(),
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
      "paymaster-evidence/results.json",
      JSON.stringify(report, null, 2)
    );
  }
}
await cheat("surfnet_setTokenAccount", [
  owner,
  mints.USDC,
  { amount: 100000000 },
]);
await check(
  "zero-SOL owner setup is funded including rent; cap and forged signature rejected",
  async () => {
    assert.equal(await c.getBalance(k.publicKey), 0);
    await assert.rejects(() => quote({ action: "setup" }, "USDC", "1"), /cap/);
    const q = await quote({ action: "setup" }),
      t = VersionedTransaction.deserialize(
        Buffer.from(q.transaction, "base64")
      );
    t.signatures[1].fill(5);
    await assert.rejects(
      () =>
        api("/paymaster/submit", {
          quoteId: q.id,
          transaction: Buffer.from(t.serialize()).toString("base64"),
        }),
      /signature/
    );
    t.signatures[1].fill(0);
    t.message.recentBlockhash = Keypair.generate().publicKey.toBase58();
    t.sign([k]);
    await assert.rejects(
      () =>
        api("/paymaster/submit", {
          quoteId: q.id,
          transaction: Buffer.from(t.serialize()).toString("base64"),
        }),
      /differs/
    );
    const before = await balance("USDC"),
      r = await send(q);
    assert.equal(before - (await balance("USDC")), BigInt(q.feeUnits));
    assert.equal(await c.getBalance(k.publicKey), 0);
    return r;
  }
);
await check(
  "zero-SOL USDC transfer charges exact token fee; duplicate submit is idempotent",
  async () => {
    const p = await api("/spend/preview", {
        owner,
        asset: "USDC",
        amount: "2",
        to: recipient.toBase58(),
      }),
      q = await quote({
        action: "send",
        asset: "USDC",
        amount: "2",
        to: recipient.toBase58(),
        spendQuoteId: p.id,
      }),
      before = await balance("USDC"),
      r = await send(q);
    assert.equal(await balance("USDC", recipient), 2000000n);
    assert.equal(
      before - (await balance("USDC")),
      2000000n + BigInt(q.feeUnits)
    );
    assert.equal(await c.getBalance(k.publicKey), 0);
    return r;
  }
);
await check("zero-SOL Jupiter deposit is sponsored", async () => {
  const q = await quote({
      action: "deposit",
      asset: "USDC",
      protocol: "jupiter",
      amount: "50",
    }),
    r = await send(q);
  assert.equal(await c.getBalance(k.publicKey), 0);
  return r;
});
await check(
  "Earn-only USDC send merges fee into one Jupiter redemption",
  async () => {
    const existing = await balance("USDC");
    await cheat("surfnet_setTokenAccount", [owner, mints.USDC, { amount: 0 }]);
    const p = await api("/spend/preview", {
        owner,
        asset: "USDC",
        amount: "2",
        to: recipient.toBase58(),
      }),
      q = await quote({
        action: "send",
        asset: "USDC",
        amount: "2",
        to: recipient.toBase58(),
        spendQuoteId: p.id,
      }),
      r = await send(q),
      raw = JSON.parse(
        await fs.readFile(
          "paymaster-evidence/transactions/" + r.signature + ".json"
        )
      );
    assert.equal(
      raw.meta.logMessages.filter((l) =>
        l.includes("Instruction: WithdrawFromJupiter")
      ).length,
      1
    );
    assert.equal(await balance("USDC"), 0n);
    assert.equal(await c.getBalance(k.publicKey), 0);
    return { ...r, removedFixtureWalletUnits: String(existing) };
  }
);
await check(
  "withdrawal output pays USDC fee without a second Earn redemption",
  async () => {
    const q = await quote({
        action: "withdraw",
        asset: "USDC",
        protocol: "jupiter",
        amount: "1",
      }),
      r = await send(q);
    assert.equal(await balance("USDC"), 1000000n - BigInt(q.feeUnits));
    assert.equal(await c.getBalance(k.publicKey), 0);
    return r;
  }
);
await check(
  "USDT is accepted as fee token for a zero-SOL transfer",
  async () => {
    await cheat("surfnet_setTokenAccount", [
      owner,
      mints.USDT,
      { amount: 10000000 },
    ]);
    const p = await api("/spend/preview", {
        owner,
        asset: "USDC",
        amount: "0.1",
        to: recipient.toBase58(),
      }),
      q = await quote(
        {
          action: "send",
          asset: "USDC",
          amount: "0.1",
          to: recipient.toBase58(),
          spendQuoteId: p.id,
        },
        "USDT"
      ),
      before = await balance("USDT"),
      r = await send(q);
    assert.equal(before - (await balance("USDT")), BigInt(q.feeUnits));
    return r;
  }
);
await check("wSOL is accepted as fee token with zero native SOL", async () => {
  const admin = Keypair.fromSecretKey(
      Uint8Array.from(JSON.parse(await fs.readFile("test-payer.json")))
    ),
    mint = new PublicKey(mints.WSOL),
    dest = ata(mint, k.publicKey);
  await sendAndConfirmTransaction(
    c,
    new Transaction().add(
      createAta(admin.publicKey, dest, k.publicKey, mint),
      SystemProgram.transfer({
        fromPubkey: admin.publicKey,
        toPubkey: dest,
        lamports: 50000000,
      }),
      createSyncNativeInstruction(dest)
    ),
    [admin]
  );
  const p = await api("/spend/preview", {
      owner,
      asset: "USDC",
      amount: "0.1",
      to: recipient.toBase58(),
    }),
    q = await quote(
      {
        action: "send",
        asset: "USDC",
        amount: "0.1",
        to: recipient.toBase58(),
        spendQuoteId: p.id,
      },
      "WSOL"
    ),
    before = await balance("WSOL"),
    r = await send(q);
  assert.equal(before - (await balance("WSOL")), BigInt(q.feeUnits));
  assert.equal(await c.getBalance(k.publicKey), 0);
  return r;
});
await check("real zero-SOL Raydium swap pays fee in USDT", async () => {
  const sq = await api("/swap/quote", {
      owner,
      inputAsset: "WSOL",
      outputAsset: "USDC",
      amount: "0.001",
      slippageBps: 100,
    }),
    q = await quote({ action: "swap", quoteId: sq.id }, "USDT"),
    r = await send(q);
  assert.equal(await c.getBalance(k.publicKey), 0);
  return r;
});
await check(
  "Pro delegation and full funding work without SOL; bot scans enabled wallet",
  async () => {
    const challenge = await api("/managed/challenge", {
        owner,
        action: "register",
        policy: { mode: "full" },
      }),
      q = await quote({ action: "delegate" }, "USDT"),
      delegation = await send(q),
      key = createPrivateKey({
        key: Buffer.concat([
          Buffer.from("302e020100300506032b657004220420", "hex"),
          Buffer.from(k.secretKey.slice(0, 32)),
        ]),
        format: "der",
        type: "pkcs8",
      }),
      signature = sign(null, Buffer.from(challenge.message), key).toString(
        "base64"
      );
    await api("/managed/approve", { challengeId: challenge.id, signature });
    const fq = await quote({ action: "fundAllManaged" }, "USDT"),
      funding = await send(fq);
    assert.equal(await balance("USDT"), 0n);
    assert.equal(await c.getBalance(k.publicKey), 0);
    let status;
    for (let i = 0; i < 8; i++) {
      status = await api("/managed/status?owner=" + owner);
      if (status.scannedAt && status.lastSignature) break;
      await new Promise((r) => setTimeout(r, 3000));
    }
    assert.equal(status.active, true);
    assert(status.scannedAt);
    assert(status.lastSignature);
    const state = await api("/state?owner=" + owner);
    assert.equal(state.earn.botConnected, true);
    return { delegation, funding, bot: status };
  }
);
await check(
  "zero-SOL multi-Earn action mints Raydium LP and pays fee from USDT",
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
        "USDT"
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
console.log(report.checks.map((x) => x.status + " " + x.name).join("\n"));
if (report.checks.some((x) => x.status === "FAIL")) process.exitCode = 1;
