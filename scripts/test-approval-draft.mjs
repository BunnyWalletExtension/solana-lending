import assert from "node:assert/strict";
import { Keypair, Connection, VersionedTransaction } from "@solana/web3.js";
const c = new Connection("http://127.0.0.1:19999", "confirmed"),
  k = Keypair.generate(),
  owner = k.publicKey.toBase58(),
  to = Keypair.generate().publicKey.toBase58();
async function api(route, body) {
  const r = await fetch("http://127.0.0.1:18897" + route, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    d = await r.json();
  if (!r.ok) throw Error(d.error);
  return d;
}
async function token(mint, amount) {
  const r = await fetch(c.rpcEndpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "surfnet_setTokenAccount",
      params: [owner, mint, { amount }],
    }),
  }).then((r) => r.json());
  if (r.error) throw Error(JSON.stringify(r.error));
}
await token("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", 100000000);
await token("Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", 100000000);
const preview = await api("/spend/preview", {
    owner,
    to,
    asset: "USDC",
    amount: "2",
  }),
  draft = await api("/paymaster/draft", {
    owner,
    request: {
      action: "send",
      asset: "USDC",
      amount: "2",
      to,
      spendQuoteId: preview.id,
    },
  });
const first = await api("/paymaster/quote", {
    quoteId: draft.id,
    feeAsset: "USDC",
    maxFeeUnits: "5000000",
  }),
  old = VersionedTransaction.deserialize(
    Buffer.from(first.transaction, "base64")
  );
old.sign([k]);
const second = await api("/paymaster/quote", {
  quoteId: draft.id,
  feeAsset: "USDT",
  maxFeeUnits: "5000000",
});
assert.equal(first.id, second.id);
assert.equal(second.revision, first.revision + 1);
assert.equal(second.summary.to, to);
assert.equal(second.summary.amount, "2");
assert(second.summary.programs.length > 0);
await assert.rejects(
  () =>
    api("/paymaster/submit", {
      quoteId: draft.id,
      transaction: Buffer.from(old.serialize()).toString("base64"),
    }),
  /differs/
);
await assert.rejects(() =>
  api("/paymaster/quote", {
    quoteId: draft.id,
    feeAsset: "WSOL",
    maxFeeUnits: "50000000",
  })
);
const final = await api("/paymaster/quote", {
    quoteId: draft.id,
    feeAsset: "USDT",
    maxFeeUnits: "5000000",
  }),
  tx = VersionedTransaction.deserialize(
    Buffer.from(final.transaction, "base64")
  );
tx.sign([k]);
const r = await api("/paymaster/submit", {
  quoteId: draft.id,
  transaction: Buffer.from(tx.serialize()).toString("base64"),
});
assert.equal(r.status, "CONFIRMED");
assert.equal(await c.getBalance(k.publicKey), 0);
const again = await api("/paymaster/submit", {
  quoteId: draft.id,
  transaction: Buffer.from(tx.serialize()).toString("base64"),
});
assert.equal(again.signature, r.signature);
const d2 = await api("/paymaster/draft", {
  owner,
  request: { action: "setup" },
});
await api("/paymaster/cancel", { quoteId: d2.id });
await assert.rejects(
  () =>
    api("/paymaster/quote", {
      quoteId: d2.id,
      feeAsset: "USDC",
      maxFeeUnits: "5000000",
    }),
  /unavailable/
);
console.log(
  JSON.stringify(
    {
      status: "PASS",
      checks: [
        "immutable consumed action survives fee changes",
        "stale signed bytes rejected",
        "insufficient fee token recoverable",
        "cancel blocks quote",
        "zero SOL owner",
        "idempotent submit",
      ],
      owner,
      signature: r.signature,
    },
    null,
    2
  )
);
