import test from "node:test";
import assert from "node:assert/strict";
import {
  planMultiFunding,
  performanceFee,
  fundingUnits,
  assertMultiFundingUnchanged,
} from "./multi-funding-logic.mjs";
const src = (over = {}) => ({
  wallet: "0",
  bank: "0",
  earned: "2000000000",
  principal: "1900000000",
  feeBps: 500,
  shares: "1000",
  protocol: "save",
  sourceId: "save:wsol",
  ...over,
});
const run = (inputs, assets = {}, nativeLamports = "70000000", extra = {}) =>
  planMultiFunding({
    inputs,
    assets,
    nativeLamports,
    valuationToleranceBps: 0,
    ...extra,
  });
test("joint SOL/wSOL allocation coalesces one Earn release and whole-position fee", () => {
  const p = run(
    [
      { asset: "USDC", units: "100000000" },
      { asset: "WSOL", units: "500000000" },
      { asset: "SOL", units: "200000000" },
    ],
    {
      USDC: src({
        wallet: "20000000",
        bank: "5000000",
        earned: "200000000",
        principal: "190000000",
        sourceId: "jup:usdc",
        protocol: "jupiter",
      }),
      WSOL: src({ wallet: "100000000", bank: "50000000" }),
    }
  );
  assert.equal(p.redemptions.length, 2);
  assert.equal(p.allocated.WSOL.fromEarn, "500000000");
  assert.equal(p.redemptions[1].expectedFee, "5000000");
  assert.equal(p.conversions.unwrapUnits, "150000000");
  assert.equal(p.native.reserveLamports, "20000000");
});
test("wallet then idle bank then Earn; duplicate input aggregation", () => {
  const p = run(
    [
      { asset: "USDC", units: "30" },
      { asset: "USDC", units: "70" },
    ],
    {
      USDC: src({
        wallet: "20",
        bank: "5",
        earned: "100",
        principal: "100",
        sourceId: "jup",
        protocol: "jupiter",
      }),
    }
  );
  assert.deepEqual(p.allocated.USDC, {
    requiredUnits: "100",
    fromWallet: "20",
    fromBank: "5",
    fromEarn: "75",
  });
  assert.equal(p.redemptions.length, 1);
});
test("unused Earn does not charge fees", () => {
  const p = run([{ asset: "USDC", units: "10" }], {
    USDC: src({ wallet: "10" }),
  });
  assert.equal(p.redemptions.length, 0);
});
test("wrap uses surplus SOL while protecting simultaneous native demand", () => {
  const p = run(
    [
      { asset: "SOL", units: "100000000" },
      { asset: "WSOL", units: "50000000" },
    ],
    {},
    "200000000"
  );
  assert.equal(p.conversions.wrapUnits, "50000000");
  assert.equal(p.native.fromWallet, "150000000");
});
test("does not count wSOL twice", () =>
  assert.throws(
    () =>
      run(
        [
          { asset: "SOL", units: "100000000" },
          { asset: "WSOL", units: "100000000" },
        ],
        { WSOL: { wallet: "100000000" } },
        "20000000"
      ),
    /jointly/
  ));
test("future unwrap cannot pay upfront gas", () =>
  assert.throws(
    () =>
      run(
        [{ asset: "SOL", units: "1" }],
        { WSOL: { wallet: "100000000" } },
        "0"
      ),
    /upfront/
  ));
test("unredeemable Earn cannot fund action", () =>
  assert.throws(
    () =>
      run([{ asset: "USDC", units: "1" }], {
        USDC: src({ redeemable: false }),
      }),
    /Not enough/
  ));
test("unsupported tokens, zero/negative/floating amounts and overflow rejected", () => {
  for (const a of ["0", "-1", "1.2", "18446744073709551616"])
    assert.throws(() => run([{ asset: "USDC", units: a }]));
  assert.throws(() => fundingUnits(1));
  assert.throws(() => run([{ asset: "FAKE", units: "1" }]));
  assert.throws(() =>
    run([
      { asset: "USDC", units: "18446744073709551615" },
      { asset: "USDC", units: "1" },
    ])
  );
});
test("fee boundary cases and full-position fee", () => {
  assert.equal(performanceFee(110n, 100n, 500), 0n);
  assert.equal(performanceFee(200n, 100n, 10000), 100n);
  assert.equal(performanceFee(50n, 100n, 500), 0n);
  assert.throws(() => performanceFee(1n, 0n, 10001));
});
test("review rejects source, shares or allocation changes", () => {
  const a = run([{ asset: "WSOL", units: "10" }], { WSOL: src() });
  assertMultiFundingUnchanged(a, structuredClone(a));
  for (const mutate of [
    (p) => (p.redemptions[0].expectedShares = "1001"),
    (p) => (p.redemptions[0].protocol = "wasabi"),
    (p) => (p.allocated.WSOL.fromEarn = "11"),
  ]) {
    const b = structuredClone(a);
    mutate(b);
    assert.throws(() => assertMultiFundingUnchanged(a, b), /changed/);
  }
});
test("deterministic conservation across 500 allocations", () => {
  for (let i = 1; i <= 500; i++) {
    const n = BigInt(i),
      p = run(
        [
          { asset: "USDC", units: String(n) },
          { asset: "WSOL", units: String(n * 2n) },
          { asset: "SOL", units: String(n) },
        ],
        {
          USDC: src({
            wallet: String(n / 3n),
            bank: "1",
            earned: "100000",
            principal: "100000",
            sourceId: "u",
          }),
          WSOL: src({
            wallet: String(n / 4n),
            bank: "2",
            earned: "100000",
            principal: "100000",
          }),
        },
        "20000000"
      );
    for (const a of ["USDC", "WSOL"]) {
      const s = p.allocated[a];
      assert.equal(
        BigInt(s.fromWallet) + BigInt(s.fromBank) + BigInt(s.fromEarn),
        BigInt(s.requiredUnits)
      );
    }
    assert.equal(
      BigInt(p.allocated.WSOL.requiredUnits) +
        BigInt(p.conversions.wrapUnits) -
        BigInt(p.conversions.unwrapUnits),
      BigInt(p.requested.WSOL)
    );
    assert.equal(
      BigInt(p.native.fromWallet) -
        BigInt(p.conversions.wrapUnits) +
        BigInt(p.conversions.unwrapUnits),
      BigInt(p.requested.SOL)
    );
  }
});
