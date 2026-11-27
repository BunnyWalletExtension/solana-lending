import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)),
  root = process.env.SURFPOOL_STAGE || process.cwd(),
  apiPort = process.env.SURFPOOL_API_PORT || "18787",
  botPort = process.env.BUNNY_BOT_PORT || "18788",
  rpc = process.env.SURFPOOL_RPC_URL || "http://127.0.0.1:18999";
if (!["localhost", "127.0.0.1"].includes(new URL(rpc).hostname))
  throw Error("Local Surfpool only");
await fs.access(path.join(root, "paymaster-keypair.json"));
const bot =
  process.env.BUNNY_BOT_SOURCE ||
  fileURLToPath(new URL("../../bunny-bot/src/server.mjs", import.meta.url));
await fs.access(bot);
const env = {
  ...process.env,
  BUNNY_PAYMASTER_ENABLED: "1",
  SURFPOOL_SYNC_CLOCK: "1",
  SURFPOOL_STAGE: root,
  SURFPOOL_API_PORT: apiPort,
  SURFPOOL_RPC_URL: rpc,
  BUNNY_BOT_PORT: botPort,
  BUNNY_WALLET_API_URL: `http://127.0.0.1:${apiPort}`,
};
let stopping = false;
const children = new Set(),
  timers = new Set();
function run(name, file, attempt = 0) {
  if (stopping) return;
  const child = spawn(process.execPath, [file], {
    cwd: root,
    env,
    stdio: "inherit",
  });
  children.add(child);
  const started = Date.now();
  child.once("exit", (code, signal) => {
    children.delete(child);
    if (stopping) return;
    const n = Date.now() - started > 60000 ? 0 : attempt + 1,
      delay = Math.min(30000, 1000 * 2 ** Math.min(n, 5));
    console.error(
      `${name} exited (${code ?? signal}); restarting in ${delay}ms`
    );
    const timer = setTimeout(() => {
      timers.delete(timer);
      run(name, file, n);
    }, delay);
    timers.add(timer);
  });
  child.once("error", (e) => console.error(`${name}: ${e.message}`));
}
run("wallet-api", path.join(here, "surfpool-wallet-api.mjs"));
run("bunny-bot", bot);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    stopping = true;
    for (const t of timers) clearTimeout(t);
    for (const child of children) child.kill(signal);
  });
console.log(`Wallet stack: API ${apiPort}, bot ${botPort}, RPC ${rpc}`);
