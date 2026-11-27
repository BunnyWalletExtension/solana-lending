// Surfpool 0.10 workaround: create a real loader buffer, stage only the .so bytes
// with the local account cheatcode, then execute the real loader Upgrade.
import fs from "node:fs/promises";
import {
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  ComputeBudgetProgram,
  SYSVAR_RENT_PUBKEY,
  SYSVAR_CLOCK_PUBKEY,
} from "@solana/web3.js";
const url = process.env.SURFPOOL_RPC_URL || "http://127.0.0.1:18999";
if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname))
  throw Error("Local Surfpool deployment only");
const rpc = async (method, params = []) => {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(20000),
  }).then((r) => r.json());
  if (r.error) throw Error(JSON.stringify(r.error));
  return r.result;
};
const admin = Keypair.fromSecretKey(
    Uint8Array.from(
      JSON.parse(
        await fs.readFile(
          process.env.SURFPOOL_ADMIN_KEYPAIR ||
            "/private/tmp/bunny-complex-review/test-payer.json"
        )
      )
    )
  ),
  program = new PublicKey("81WCYpPxa2EiHC5dcQ3g5ZrREC8isjsQvNbziiAcwYeN"),
  loader = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111"),
  buffer = Keypair.generate(),
  binary = await fs.readFile(
    process.env.SURFPOOL_PROGRAM_BINARY ||
      "/private/tmp/bunny-multi-funding/target/deploy/solana_lending.so"
  ),
  pa = (await rpc("getAccountInfo", [String(program), { encoding: "base64" }]))
    .value,
  pd = new PublicKey(Buffer.from(pa.data[0], "base64").subarray(4, 36));
async function send(ixs, signers = [admin]) {
  const b = (await rpc("getLatestBlockhash", [{ commitment: "confirmed" }]))
      .value,
    t = new Transaction({ feePayer: admin.publicKey, ...b }).add(...ixs);
  t.sign(...signers);
  const signature = await rpc("sendTransaction", [
    t.serialize().toString("base64"),
    { encoding: "base64", preflightCommitment: "confirmed" },
  ]);
  for (let i = 0; i < 100; i++) {
    const s = (
      await rpc("getSignatureStatuses", [
        [signature],
        { searchTransactionHistory: true },
      ])
    ).value[0];
    if (s?.err) throw Error(JSON.stringify(s.err));
    if (s && ["confirmed", "finalized"].includes(s.confirmationStatus))
      return signature;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw Error("Local upgrade confirmation timed out: " + signature);
}
// Undo an earlier account-byte-only load if a backup was explicitly provided;
// that operation did not update the VM program cache on Surfpool 0.10.
if (process.env.SURFPOOL_PROGRAMDATA_BACKUP) {
  const a = (await rpc("getAccountInfo", [String(pd), { encoding: "base64" }]))
    .value;
  await rpc("surfnet_setAccount", [
    String(pd),
    {
      lamports: a.lamports,
      owner: a.owner,
      executable: a.executable,
      data: (
        await fs.readFile(process.env.SURFPOOL_PROGRAMDATA_BACKUP)
      ).toString("hex"),
    },
  ]);
}
const size = 37 + binary.length,
  lamports = await rpc("getMinimumBalanceForRentExemption", [size]);
const create = await send(
  [
    SystemProgram.createAccount({
      fromPubkey: admin.publicKey,
      newAccountPubkey: buffer.publicKey,
      lamports,
      space: size,
      programId: loader,
    }),
    new TransactionInstruction({
      programId: loader,
      data: Buffer.alloc(4),
      keys: [
        { pubkey: buffer.publicKey, isSigner: false, isWritable: true },
        { pubkey: admin.publicKey, isSigner: false, isWritable: false },
      ],
    }),
  ],
  [admin, buffer]
);
const a = (
    await rpc("getAccountInfo", [
      String(buffer.publicKey),
      { encoding: "base64" },
    ])
  ).value,
  staged = Buffer.from(a.data[0], "base64");
binary.copy(staged, 37);
await rpc("surfnet_setAccount", [
  String(buffer.publicKey),
  {
    lamports: a.lamports,
    owner: a.owner,
    executable: false,
    data: staged.toString("hex"),
  },
]);
const data = Buffer.alloc(4);
data.writeUInt32LE(3);
const upgrade = await send([
  ComputeBudgetProgram.setComputeUnitLimit({ units: 1400000 }),
  new TransactionInstruction({
    programId: loader,
    data,
    keys: [
      { pubkey: pd, isSigner: false, isWritable: true },
      { pubkey: program, isSigner: false, isWritable: true },
      { pubkey: buffer.publicKey, isSigner: false, isWritable: true },
      { pubkey: admin.publicKey, isSigner: false, isWritable: true },
      { pubkey: SYSVAR_RENT_PUBKEY, isSigner: false, isWritable: false },
      { pubkey: SYSVAR_CLOCK_PUBKEY, isSigner: false, isWritable: false },
      { pubkey: admin.publicKey, isSigner: true, isWritable: false },
    ],
  }),
]);
console.log(
  JSON.stringify({
    program: String(program),
    create,
    upgrade,
    method: "real-loader-upgrade-with-local-buffer-staging",
  })
);
