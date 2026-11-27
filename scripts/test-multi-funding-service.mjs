import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Keypair, SYSVAR_CLOCK_PUBKEY } from "@solana/web3.js";
import { createMultiFundingService } from "./multi-funding-service.mjs";
const owner = Keypair.generate().publicKey.toBase58(),
  to = Keypair.generate().publicKey.toBase58(),
  action = {
    kind: "batchTransfer",
    transfers: [{ asset: "USDC", units: "2", to }],
  };
async function setup(storePath) {
  let now = 100000;
  const data = Buffer.alloc(40);
  data.writeBigUInt64LE(1000n);
  const connection = {
    rpcEndpoint: "http://127.0.0.1:18999",
    getGenesisHash: async () => "test-genesis",
    getAccountInfo: async (key) => {
      assert(key.equals(SYSVAR_CLOCK_PUBKEY));
      return { data };
    },
  };
  const program = {
    programId: Keypair.generate().publicKey,
    methods: {
      checkFundingDeadline: () => {},
      withdrawFromJupiterWithLimits: () => {},
      withdrawFromSaveWithLimits: () => {},
      withdrawFromWasabiWithLimits: () => {},
    },
  };
  const state = {
    solLamports: 100000000,
    smartWalletReady: true,
    holdings: Object.fromEntries(
      ["USDC", "USDT", "WSOL"].map((a) => [
        a,
        {
          availableUnits: "100",
          smartWalletUnits: "0",
          earnUnits: "0",
          unrealizedProfitUnits: "0",
        },
      ])
    ),
    positions: {},
    earn: { mode: "simple", fees: {} },
  };
  const args = {
    connection,
    program,
    earnAdapters: {},
    readState: async () => state,
    tokens: {},
    admin: {},
    adminSend: async () => {},
    storePath,
    clock: () => now,
  };
  const service = await createMultiFundingService(args);
  return { service, args, setNow: (n) => (now = n) };
}
test("preview validates intent and binding, expires without waiting", async () => {
  const { service, setNow } = await setup();
  const r = await service.preview({ owner, action });
  assert.match(r.approvalHash, /^[a-f0-9]{64}$/);
  await assert.rejects(
    () => service.build({ owner, planId: r.id, approvalHash: "changed" }),
    /Approval/
  );
  await assert.rejects(
    () => service.build({ planId: r.id, approvalHash: r.approvalHash }),
    /Owner/
  );
  setNow(r.expiresAt + 1);
  await assert.rejects(
    () => service.build({ owner, planId: r.id, approvalHash: r.approvalHash }),
    /no longer active/
  );
  assert.equal((await service.status(r.id)).status, "EXPIRED");
});
test("parallel previews reserve one owner once, without signing", async () => {
  const { service } = await setup();
  const a = await Promise.allSettled([
    service.preview({ owner, action }),
    service.preview({ owner, action }),
  ]);
  assert.equal(a.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(a.filter((x) => x.status === "rejected").length, 1);
});
test("unknown action, extra instruction bytes and zero transfer rejected", async () => {
  const { service } = await setup();
  await assert.rejects(() =>
    service.preview({ owner, action: { kind: "arbitrary", instructions: [] } })
  );
  await assert.rejects(() =>
    service.preview({ owner, action: { ...action, transaction: "evil" } })
  );
  await assert.rejects(() =>
    service.preview({
      owner,
      action: { ...action, transfers: [{ asset: "USDC", units: "0", to }] },
    })
  );
});
test("durable plan keeps lease after restart and does not submit unbuilt data", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "bunny-funded-plans-"));
  try {
    const { service, args } = await setup(path.join(dir, "plans.json"));
    const r = await service.preview({ owner, action });
    const resumed = await createMultiFundingService(args);
    assert.equal((await resumed.status(r.id)).approvalHash, r.approvalHash);
    assert.throws(() => resumed.assertOwnerFree(owner), /pending/);
    await assert.rejects(
      () => resumed.submit({ planId: r.id, transaction: "bad" }),
      /Build and review/
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("cancelling a reviewed plan requires owner and approval binding, then releases lease", async () => {
  const { service } = await setup(),
    p = await service.preview({ owner, action });
  await assert.rejects(
    () => service.cancel({ planId: p.id, approvalHash: p.approvalHash }),
    /Owner/
  );
  await assert.rejects(
    () =>
      service.cancel({ owner: to, planId: p.id, approvalHash: p.approvalHash }),
    /Unknown/
  );
  await assert.rejects(
    () => service.cancel({ owner, planId: p.id, approvalHash: "wrong" }),
    /cancel/
  );
  assert.equal(
    (
      await service.cancel({
        owner,
        planId: p.id,
        approvalHash: p.approvalHash,
      })
    ).status,
    "EXPIRED"
  );
  assert.doesNotThrow(() => service.assertOwnerFree(owner));
  assert((await service.preview({ owner, action })).id !== p.id);
});
test("sponsored settlement releases only the matching completed action", async () => {
  const { service } = await setup();
  const r = await service.preview({ owner, action }),
    plan = { id: r.id, owner, approvalHash: r.approvalHash };
  await service.bindSponsored(plan, "test-signature");
  assert.throws(() => service.assertOwnerFree(owner), /pending/);
  await assert.rejects(
    () => service.settleSponsored(plan, "wrong-signature", "CONFIRMED"),
    /does not match/
  );
  await service.settleSponsored(plan, "test-signature", "UNKNOWN");
  assert.throws(() => service.assertOwnerFree(owner), /pending/);
  await service.settleSponsored(plan, "test-signature", "CONFIRMED");
  service.assertOwnerFree(owner);
  assert.equal((await service.status(r.id)).status, "CONFIRMED");
  assert((await service.preview({ owner, action })).id);
});
