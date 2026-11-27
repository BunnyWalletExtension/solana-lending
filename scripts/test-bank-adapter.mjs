import test from "node:test";
import assert from "node:assert/strict";
import { bankUnits } from "./bank-adapter.mjs";
test("bank amount uses exact base units", () => {
  assert.equal(bankUnits("0.000001", 6), 1n);
  assert.equal(bankUnits("1.000000001", 9), 1000000001n);
  assert.equal(bankUnits("123.45", 6), 123450000n);
});
test("bank refuses zero, negative, float notation, excess precision and overflow", () => {
  for (const x of [
    "0",
    "-1",
    "1e3",
    "NaN",
    "1.0000001",
    "18446744073709551615",
  ])
    assert.throws(() => bankUnits(x, 6));
});
test("bank reads preserve address identity when uninitialized accounts are absent", async () => {
  const { createBankAdapter } = await import("./bank-adapter.mjs");
  const { PublicKey, Keypair } = await import("@solana/web3.js");
  const { createHash } = await import("node:crypto");
  const fs = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const dir = await fs.mkdtemp(path.join(tmpdir(), "bank-state-test-"));
  try {
    const pid = Keypair.generate().publicKey,
      owner = Keypair.generate().publicKey,
      mint = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"),
      reserve = PublicKey.findProgramAddressSync(
        [Buffer.from("USER_RESERVE_SEED"), owner.toBuffer(), mint.toBuffer()],
        pid
      )[0],
      data = Buffer.alloc(16);
    createHash("sha256")
      .update("account:UserReserve")
      .digest()
      .subarray(0, 8)
      .copy(data);
    data.writeBigUInt64LE(2000000n, 8);
    const configPath = path.join(dir, "deployment.json");
    await fs.writeFile(
      configPath,
      JSON.stringify({ programId: pid.toBase58() })
    );
    const bank = await createBankAdapter({
      configPath,
      tokens: { USDC: { mint: mint.toBase58(), decimals: 6 } },
      connection: {
        rpcEndpoint: "http://127.0.0.1:18999",
        getBalance: async () => 0,
        getAccountInfo: async (key) =>
          key.equals(pid)
            ? { executable: true }
            : key.equals(reserve)
            ? { owner: pid, data }
            : null,
        getMultipleAccountsInfo: async () => {
          throw Error(
            "Batch reads do not bind returned values to requested addresses"
          );
        },
      },
    });
    const s = await bank.state(owner);
    assert.equal(s.balances.SOL.depositedUnits, "0");
    assert.equal(s.balances.USDC.depositedUnits, "2000000");
    assert.equal(s.balances.USDC.walletUnits, "0");
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
