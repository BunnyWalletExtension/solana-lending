import test from "node:test";
import assert from "node:assert/strict";
import { quoteTokenUnits } from "./paymaster-service.mjs";
test("token fee uses ceil base units and exact wSOL lamports", () => {
  assert.equal(quoteTokenUnits(1n, "USDC"), 1n);
  assert.equal(quoteTokenUnits(1000000000n, "USDC"), 150000000n);
  assert.equal(quoteTokenUnits(11000n, "USDT"), 1650n);
  assert.equal(quoteTokenUnits(11000n, "WSOL"), 11000n);
  assert.equal(quoteTokenUnits(0n, "USDC"), 0n);
});
test("unsupported payment token and invalid price fail closed", () => {
  assert.throws(() => quoteTokenUnits(1n, "SOL"));
  assert.throws(() => quoteTokenUnits(-1n, "USDC"));
  assert.throws(() => quoteTokenUnits(1n, "USDC", 0n));
});
