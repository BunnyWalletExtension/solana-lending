// Pure multi-asset allocation. Amounts at the boundary are unsigned base-unit strings.
const U64 = (1n << 64n) - 1n;
export const FUNDING_ASSETS = Object.freeze(["SOL", "WSOL", "USDC", "USDT"]);
export function fundingUnits(v) {
  if (typeof v !== "string" || !/^\d{1,20}$/.test(v))
    throw Error("Invalid base-unit amount");
  const n = BigInt(v);
  if (n > U64) throw Error("Amount exceeds u64");
  return n;
}
const min = (a, b) => (a < b ? a : b),
  max = (a, b) => (a > b ? a : b);
const fail = (code, msg) => {
  throw Object.assign(Error(msg), { code });
};
export function performanceFee(gross, principal, bps) {
  if (!Number.isInteger(bps) || bps < 0 || bps > 10000)
    throw Error("Invalid fee bps");
  return (max(gross - principal, 0n) * BigInt(bps)) / 10000n;
}
export function planMultiFunding({
  inputs,
  assets,
  nativeLamports,
  feeAndRentBudgetLamports = "20000000",
  valuationToleranceBps = 10,
}) {
  if (!Array.isArray(inputs) || !inputs.length || inputs.length > 16)
    throw Error("Expected 1–16 inputs");
  if (
    !Number.isInteger(valuationToleranceBps) ||
    valuationToleranceBps < 0 ||
    valuationToleranceBps > 100
  )
    throw Error("Invalid valuation tolerance");
  const requested = Object.fromEntries(FUNDING_ASSETS.map((a) => [a, 0n]));
  for (const i of inputs) {
    if (
      !i ||
      Object.keys(i).some((k) => !["asset", "units"].includes(k)) ||
      !FUNDING_ASSETS.includes(i.asset)
    )
      throw Error("Unsupported input");
    const n = fundingUnits(i.units);
    if (!n) throw Error("Input must be positive");
    requested[i.asset] += n;
    if (requested[i.asset] > U64) throw Error("Input sum exceeds u64");
  }
  const reserve = fundingUnits(feeAndRentBudgetLamports),
    sol = fundingUnits(nativeLamports);
  if (sol < reserve)
    fail("INSUFFICIENT_UPFRONT_SOL", "Keep SOL for upfront fees and rent");
  const sources = {};
  for (const a of ["USDC", "USDT", "WSOL"]) {
    const s = assets[a] || {},
      wallet = fundingUnits(s.wallet || "0"),
      bank = fundingUnits(s.bank || "0"),
      gross = fundingUnits(s.earned || "0"),
      principal = fundingUnits(s.principal || "0");
    const feeBps = s.feeBps ?? 0,
      minGross = (gross * BigInt(10000 - valuationToleranceBps)) / 10000n,
      fee = performanceFee(gross, principal, feeBps),
      feeMin = performanceFee(minGross, principal, feeBps),
      grossUpper = gross + (gross * 5n + 9999n) / 10000n;
    const usable = s.redeemable !== false && !!s.protocol && !!s.sourceId;
    sources[a] = {
      wallet,
      bank,
      gross,
      principal,
      feeBps,
      minGross,
      fee,
      maxFee: performanceFee(grossUpper, principal, feeBps),
      netMin: usable ? minGross - feeMin : 0n,
      source: s,
    };
  }
  const nativeAvailable = sol - reserve,
    directSol = min(nativeAvailable, requested.SOL),
    unwrap = requested.SOL - directSol,
    wsolNeeded = requested.WSOL + unwrap;
  const ws = sources.WSOL,
    wsolAvailable = ws.wallet + ws.bank + ws.netMin,
    wrap = max(wsolNeeded - wsolAvailable, 0n);
  if (wrap > nativeAvailable - directSol)
    fail(
      "INSUFFICIENT_ASSET",
      "Not enough jointly available SOL/wSOL after fees"
    );
  const allocated = {},
    redemptions = [];
  for (const a of ["USDC", "USDT", "WSOL"]) {
    const amount = a === "WSOL" ? wsolNeeded - wrap : requested[a],
      s = sources[a];
    if (amount > s.wallet + s.bank + s.netMin)
      fail(
        "INSUFFICIENT_ASSET",
        `Not enough ${a} after Earn fees and valuation buffer`
      );
    const wallet = min(s.wallet, amount),
      bank = min(s.bank, amount - wallet),
      earn = amount - wallet - bank;
    allocated[a] = {
      requiredUnits: String(amount),
      fromWallet: String(wallet),
      fromBank: String(bank),
      fromEarn: String(earn),
    };
    if (earn) {
      const source = s.source;
      if (redemptions.some((r) => r.sourceId === source.sourceId))
        throw Error("Duplicate position identity");
      redemptions.push({
        asset: a,
        sourceId: source.sourceId,
        protocol: source.protocol,
        releaseUnits: String(earn),
        minReceived: String(s.minGross),
        maxFee: String(s.maxFee),
        expectedShares: source.shares,
        expectedPrincipal: String(s.principal),
        expectedFeeBps: String(s.feeBps),
        expectedFee: String(s.fee),
        expectedRedeposit: String(s.gross - s.fee - earn),
      });
    }
  }
  return {
    version: 1,
    atomic: true,
    requested: Object.fromEntries(
      Object.entries(requested).map(([a, n]) => [a, String(n)])
    ),
    allocated,
    redemptions,
    conversions: { wrapUnits: String(wrap), unwrapUnits: String(unwrap) },
    native: {
      fromWallet: String(directSol + wrap),
      reserveLamports: String(reserve),
    },
    valuationToleranceBps,
  };
}
// Rebuilding must not silently enlarge a reviewed source or exit cost.
export function assertMultiFundingUnchanged(approved, current) {
  if (
    JSON.stringify(approved.requested) !== JSON.stringify(current.requested) ||
    JSON.stringify(approved.conversions) !==
      JSON.stringify(current.conversions) ||
    approved.native.fromWallet !== current.native.fromWallet
  )
    fail("STATE_CHANGED", "Funding changed; review again");
  for (const a of ["USDC", "USDT", "WSOL"])
    if (
      JSON.stringify(approved.allocated[a]) !==
      JSON.stringify(current.allocated[a])
    )
      fail("STATE_CHANGED", "Funding allocation changed; review again");
  const key = (r) =>
    [
      r.asset,
      r.sourceId,
      r.protocol,
      r.releaseUnits,
      r.expectedShares,
      r.expectedPrincipal,
      r.expectedFeeBps,
    ].join(":");
  if (
    approved.redemptions.map(key).join("|") !==
    current.redemptions.map(key).join("|")
  )
    fail("STATE_CHANGED", "Earn position or policy changed; review again");
  for (let i = 0; i < current.redemptions.length; i++)
    if (
      fundingUnits(current.redemptions[i].expectedFee) >
      fundingUnits(approved.redemptions[i].maxFee)
    )
      fail("FEE_CHANGED", "Earn fee exceeds approval");
}
