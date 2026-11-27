import fs from "node:fs/promises";
import path from "node:path";
import { Connection, Keypair } from "@solana/web3.js";
const root = process.env.SURFPOOL_STAGE || process.cwd(),
  rpc = process.env.SURFPOOL_RPC_URL || "http://127.0.0.1:18999";
if (!["localhost", "127.0.0.1"].includes(new URL(rpc).hostname))
  throw Error("Disposable local treasury only");
const file = path.join(root, "paymaster-keypair.json");
let key;
try {
  key = Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(await fs.readFile(file, "utf8")))
  );
} catch (e) {
  if (e.code !== "ENOENT") throw e;
  key = Keypair.generate();
  await fs.writeFile(file, JSON.stringify([...key.secretKey]), {
    mode: 0o600,
    flag: "wx",
  });
}
const c = new Connection(rpc, "confirmed");
if ((await c.getBalance(key.publicKey)) < 1000000000) {
  const signature = await c.requestAirdrop(key.publicKey, 5000000000);
  const r = await c.confirmTransaction(signature, "confirmed");
  if (r.value.err) throw Error("Local treasury faucet failed");
}
console.log("Local paymaster ready:", key.publicKey.toBase58());
