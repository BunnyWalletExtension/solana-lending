import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { Keypair, Connection, VersionedTransaction } from "@solana/web3.js";
import { getAccount } from "@solana/spl-token";
const base = "http://127.0.0.1:18887",
  c = new Connection("http://127.0.0.1:19999", "confirmed"),
  k = Keypair.generate(),
  owner = k.publicKey.toBase58(),
  report = { owner, checks: [] };
await fs.mkdir("multi-evidence/transactions", { recursive: true });
async function api(p, b) {
  const r = await fetch(base + p, {
    ...(b
      ? {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(b),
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
async function legacy(action, extra = {}) {
  const b = await api("/build", { owner, action, ...extra });
  const { Transaction } = await import("@solana/web3.js");
  const t =
    b.version === 0
      ? VersionedTransaction.deserialize(Buffer.from(b.transaction, "base64"))
      : Transaction.from(Buffer.from(b.transaction, "base64"));
  b.version === 0 ? t.sign([k]) : t.sign(k);
  return api("/submit", {
    ...b,
    transaction: Buffer.from(t.serialize()).toString("base64"),
  });
}
async function check(name, fn) {
  try {
    const details = await fn();
    report.checks.push({ name, status: "PASS", details });
    console.log("PASS", name);
    return details;
  } catch (e) {
    report.checks.push({
      name,
      status: "FAIL",
      error: e.message,
      logs: e.logs,
    });
    console.log("FAIL", name, e.message);
  } finally {
    await fs.writeFile(
      "multi-evidence/results.json",
      JSON.stringify(report, null, 2)
    );
  }
}
await check(
  "prepare Jupiter USDC and Wasabi wSOL positions with empty wallet token balances",
  async () => {
    console.log("setup faucet start");
    await api("/fund", { owner });
    console.log("setup faucet done");
    await legacy("setup");
    console.log("setup wallet done");
    await legacy("deposit", {
      asset: "USDC",
      protocol: "jupiter",
      amount: "1000",
    });
    console.log("setup Jupiter done");
    await legacy("deposit", { asset: "WSOL", protocol: "wasabi", amount: "1" });
    console.log("setup Wasabi done");
    const s = await api("/state?owner=" + owner);
    assert.equal(s.balances.USDC, 0);
    assert.equal(s.balances.WSOL, 0);
    return s;
  }
);
const p = await check(
  "preview real Raydium LP draws from both Earn positions",
  async () => {
    const p = await api("/actions/preview", {
      owner,
      action: {
        kind: "raydiumLiquidity",
        poolId: "47hq28mcL7q5GhBg7epyGF2dnuJd4MKFt8QhT7CzYUp4",
        maxAmounts: [
          { asset: "USDC", units: "20000000" },
          { asset: "WSOL", units: "20000000" },
        ],
        slippageBps: 50,
      },
    });
    assert.equal(p.funding.redemptions.length, 2);
    assert(p.funding.redemptions.some((x) => x.protocol === "jupiter"));
    assert(p.funding.redemptions.some((x) => x.protocol === "wasabi"));
    return p;
  }
);
if (p) {
  await check(
    "owner lease blocks a second action and legacy mutation",
    async () => {
      await assert.rejects(
        () =>
          api("/actions/preview", {
            owner,
            action: {
              kind: "batchTransfer",
              transfers: [
                {
                  asset: "USDC",
                  units: "1",
                  to: Keypair.generate().publicKey.toBase58(),
                },
              ],
            },
          }),
        /pending/
      );
      await assert.rejects(
        () =>
          api("/build", {
            owner,
            action: "withdraw",
            asset: "USDC",
            protocol: "jupiter",
            amount: "1",
          }),
        /pending/
      );
      return { blocked: true };
    }
  );
  const b = await check(
    "compile and simulate atomic two-protocol funding plus LP deposit",
    async () => {
      const request = { owner, planId: p.id, approvalHash: p.approvalHash };
      await assert.rejects(
        () => api("/actions/build", { ...request, approvalHash: "wrong" }),
        /Approval/
      );
      const [a, b] = await Promise.all([
        api("/actions/build", request),
        api("/actions/build", request),
      ]);
      assert.equal(a.transaction, b.transaction);
      assert(a.serializedBytes <= 1232);
      return a;
    }
  );
  if (b) {
    await check("forged signature cannot consume a built plan", async () => {
      const t = VersionedTransaction.deserialize(
        Buffer.from(b.transaction, "base64")
      );
      t.signatures[0].fill(7);
      await assert.rejects(
        () =>
          api("/actions/submit", {
            planId: p.id,
            transaction: Buffer.from(t.serialize()).toString("base64"),
          }),
        /Invalid owner signature/
      );
      const status = await api("/actions/" + p.id);
      assert.equal(status.status, "BUILT");
      return { status: status.status };
    });
    await check(
      "reject changed target instruction before submission",
      async () => {
        const t = VersionedTransaction.deserialize(
          Buffer.from(b.transaction, "base64")
        );
        t.message.compiledInstructions.at(-1).data[8] ^= 1;
        t.sign([k]);
        await assert.rejects(
          () =>
            api("/actions/submit", {
              planId: p.id,
              transaction: Buffer.from(t.serialize()).toString("base64"),
            }),
          /differs/
        );
        return { rejected: true };
      }
    );
    await check(
      "confirmed two Earn redemptions plus real LP mint in a single signature",
      async () => {
        const before = await api("/state?owner=" + owner),
          t = VersionedTransaction.deserialize(
            Buffer.from(b.transaction, "base64")
          );
        t.sign([k]);
        const body = {
          planId: p.id,
          transaction: Buffer.from(t.serialize()).toString("base64"),
        };
        const [r, parallel] = await Promise.all([
          api("/actions/submit", body),
          api("/actions/submit", body),
        ]);
        assert.equal(parallel.signature, r.signature);
        assert.equal(r.status, "CONFIRMED");
        const raw = await c.getTransaction(r.signature, {
          maxSupportedTransactionVersion: 0,
        });
        assert(raw && !raw.meta.err);
        await fs.writeFile(
          "multi-evidence/transactions/" + r.signature + ".json",
          JSON.stringify(raw, null, 2)
        );
        const logs = raw.meta.logMessages;
        for (const marker of [
          "WithdrawFromJupiterWithLimits",
          "WithdrawFromWasabiWithLimits",
        ])
          assert(
            logs.some((l) => l.includes(marker)),
            marker
          );
        const keys = raw.transaction.message.getAccountKeys({
          accountKeysFromLookups: raw.meta.loadedAddresses,
        });
        assert.equal(
          keys
            .get(
              raw.transaction.message.compiledInstructions.at(-1).programIdIndex
            )
            .toBase58(),
          "CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C"
        );
        const lp = await getAccount(
          c,
          new (
            await import("@solana/web3.js")
          ).PublicKey(p.action.outputs[0].account)
        );
        assert(lp.amount >= BigInt(p.action.lpUnits));
        const after = await api("/state?owner=" + owner);
        assert(after.positions.USDC.assets < before.positions.USDC.assets);
        assert(after.positions.WSOL.assets < before.positions.WSOL.assets);
        const repeated = await api("/actions/submit", body);
        assert.equal(repeated.signature, r.signature);
        assert.equal(repeated.status, "CONFIRMED");
        return { ...r, lpMinted: String(lp.amount), before, after };
      }
    );
  }
}
console.log(report.checks.map((x) => x.name + ": " + x.status).join("\n"));

if (report.checks.some((x) => x.status === "FAIL")) process.exitCode = 1;
