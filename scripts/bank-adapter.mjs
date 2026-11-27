import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  PublicKey,
  SystemProgram,
  TransactionMessage,
  VersionedTransaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync as ata,
  createAssociatedTokenAccountIdempotentInstruction as createAta,
} from "@solana/spl-token";
const disc = (name) =>
  createHash("sha256")
    .update("global:" + name)
    .digest()
    .subarray(0, 8);
const accountDisc = (name) =>
  createHash("sha256")
    .update("account:" + name)
    .digest()
    .subarray(0, 8);
export function bankUnits(value, decimals) {
  if (typeof value !== "string" || !/^\d{1,12}(\.\d{1,9})?$/.test(value))
    throw Error("Invalid bank amount");
  const [w, f = ""] = value.split(".");
  if (f.length > decimals) throw Error("Too many decimal places");
  const n =
    BigInt(w) * 10n ** BigInt(decimals) + BigInt(f.padEnd(decimals, "0"));
  if (n <= 0n || n > 18446744073709551615n)
    throw Error("Bank amount is out of range");
  return n;
}
export async function createBankAdapter({ connection: c, tokens, configPath }) {
  let config = null;
  try {
    config = JSON.parse(await fs.readFile(configPath, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const pid = config ? new PublicKey(config.programId) : null;
  function requireEnabled() {
    if (!pid) throw Error("Bank demo is not deployed");
    return pid;
  }
  function pdas(owner, asset) {
    const programId = requireEnabled(),
      mint = asset === "SOL" ? null : new PublicKey(tokens[asset].mint);
    return {
      programId,
      mint,
      info: PublicKey.findProgramAddressSync(
        [Buffer.from("BANK_INFO_SEED")],
        programId
      )[0],
      vault: PublicKey.findProgramAddressSync(
        [Buffer.from("BANK_VAULT_SEED")],
        programId
      )[0],
      reserve: PublicKey.findProgramAddressSync(
        [
          Buffer.from("USER_RESERVE_SEED"),
          owner.toBuffer(),
          ...(mint ? [mint.toBuffer()] : []),
        ],
        programId
      )[0],
    };
  }
  const assetInfo = (asset) => {
    if (asset === "SOL") return { decimals: 9 };
    if (!Object.hasOwn(tokens, asset)) throw Error("Unsupported bank asset");
    return tokens[asset];
  };
  async function ready() {
    const p = requireEnabled(),
      i = await c.getAccountInfo(p);
    if (!i?.executable) throw Error("Bank program is unavailable on Surfpool");
  }
  function instruction(owner, asset, units, withdraw) {
    const a = pdas(owner, asset),
      keys = [
        { pubkey: a.info, isSigner: false, isWritable: withdraw },
        { pubkey: a.vault, isSigner: false, isWritable: true },
      ];
    if (a.mint)
      keys.push(
        { pubkey: a.mint, isSigner: false, isWritable: true },
        { pubkey: ata(a.mint, owner), isSigner: false, isWritable: true },
        {
          pubkey: ata(a.mint, a.vault, true),
          isSigner: false,
          isWritable: true,
        }
      );
    keys.push(
      { pubkey: a.reserve, isSigner: false, isWritable: true },
      { pubkey: owner, isSigner: true, isWritable: true }
    );
    if (a.mint)
      keys.push({
        pubkey: TOKEN_PROGRAM_ID,
        isSigner: false,
        isWritable: false,
      });
    keys.push({
      pubkey: SystemProgram.programId,
      isSigner: false,
      isWritable: false,
    });
    const data = Buffer.alloc(16);
    disc((withdraw ? "withdraw" : "deposit") + (a.mint ? "_token" : "")).copy(
      data
    );
    data.writeBigUInt64LE(BigInt(units), 8);
    const ix = new TransactionInstruction({
      programId: a.programId,
      keys,
      data,
    });
    return a.mint
      ? [
          createAta(owner, ata(a.mint, owner), owner, a.mint),
          createAta(owner, ata(a.mint, a.vault, true), a.vault, a.mint),
          ix,
        ]
      : [ix];
  }
  async function state(owner) {
    await ready();
    const names = ["SOL", ...Object.keys(tokens)],
      addresses = names.map((asset) => pdas(owner, asset)),
      tokenAddresses = addresses
        .filter((a) => a.mint)
        .map((a) => ata(a.mint, owner));
    let infos;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        infos = await Promise.all(
          [...addresses.map((a) => a.reserve), ...tokenAddresses].map(
            (address) => c.getAccountInfo(address)
          )
        );
        break;
      } catch (e) {
        if (
          attempt === 2 ||
          !/Internal error|429|fetch|timeout/i.test(e.message)
        )
          throw e;
        await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
      }
    }
    const balances = {},
      sol = BigInt(await c.getBalance(owner));
    let ti = names.length;
    for (let i = 0; i < names.length; i++) {
      const asset = names[i],
        a = addresses[i],
        info = infos[i];
      if (
        info &&
        (!info.owner.equals(a.programId) ||
          info.data.length < 16 ||
          !info.data.subarray(0, 8).equals(accountDisc("UserReserve")))
      )
        throw Error("Bank reserve owner/layout mismatch");
      let available = sol;
      if (a.mint) {
        const token = infos[ti++];
        available = 0n;
        if (token) {
          if (
            !token.owner.equals(TOKEN_PROGRAM_ID) ||
            token.data.length < 165 ||
            !new PublicKey(token.data.subarray(0, 32)).equals(a.mint) ||
            !new PublicKey(token.data.subarray(32, 64)).equals(owner)
          )
            throw Error("Bank token account mismatch");
          available = token.data.readBigUInt64LE(64);
        }
      }
      balances[asset] = {
        decimals: assetInfo(asset).decimals,
        depositedUnits: info ? String(info.data.readBigUInt64LE(8)) : "0",
        walletUnits: String(available),
        reserve: a.reserve.toBase58(),
      };
    }
    return { owner: owner.toBase58(), programId: pid.toBase58(), balances };
  }

  return {
    config: () => ({
      enabled: !!pid,
      programId: pid?.toBase58() || null,
      network: "surfpool",
      rpc: c.rpcEndpoint,
      source: config?.source || null,
      assets: ["SOL", ...Object.keys(tokens)],
    }),
    state,
    async quote(owner, input) {
      if (
        Object.keys(input).some(
          (k) => !["kind", "asset", "units"].includes(k)
        ) ||
        input.kind !== "bankDeposit"
      )
        throw Error("Invalid bank action");
      assetInfo(input.asset);
      if (
        !/^[1-9]\d{0,19}$/.test(input.units) ||
        BigInt(input.units) > 18446744073709551615n
      )
        throw Error("Invalid bank amount");
      await ready();
      return {
        kind: "bankDeposit",
        programId: pid.toBase58(),
        asset: input.asset,
        units: input.units,
        inputs: [{ asset: input.asset, units: input.units }],
        outputs: [],
      };
    },
    instructions(owner, q) {
      if (q.programId !== requireEnabled().toBase58())
        throw Error("Bank program changed");
      return instruction(owner, q.asset, q.units, false);
    },
    async build(body) {
      if (
        Object.keys(body).some(
          (k) => !["owner", "action", "asset", "amount"].includes(k)
        ) ||
        !["bankDeposit", "bankWithdraw"].includes(body.action)
      )
        throw Error("Invalid bank request");
      await ready();
      const owner = new PublicKey(body.owner),
        asset = body.asset,
        n = bankUnits(body.amount, assetInfo(asset).decimals);
      if (!PublicKey.isOnCurve(owner.toBytes())) throw Error("Invalid owner");
      if (body.action === "bankWithdraw") {
        const s = await state(owner);
        if (n > BigInt(s.balances[asset].depositedUnits))
          throw Error("Amount exceeds bank deposit");
      }
      const latest = await c.getLatestBlockhash(),
        tx = new VersionedTransaction(
          new TransactionMessage({
            payerKey: owner,
            recentBlockhash: latest.blockhash,
            instructions: instruction(
              owner,
              asset,
              n,
              body.action === "bankWithdraw"
            ),
          }).compileToV0Message()
        );
      return {
        transaction: Buffer.from(tx.serialize()).toString("base64"),
        version: 0,
        ...latest,
        expiresAt: Date.now() + 120000,
      };
    },
    rentAccounts(ix, owner) {
      if (!pid || !ix.programId.equals(pid)) return [];
      if (
        ix.data.length !== 16 ||
        (!ix.data.subarray(0, 8).equals(disc("deposit")) &&
          !ix.data.subarray(0, 8).equals(disc("deposit_token")))
      )
        return [];
      const token = ix.data.subarray(0, 8).equals(disc("deposit_token")),
        asset = token
          ? Object.entries(tokens).find(
              ([, t]) => t.mint === ix.keys[2]?.pubkey.toBase58()
            )?.[0]
          : "SOL";
      if (!asset) throw Error("Bank mint mismatch");
      const a = pdas(owner, asset),
        reserve = ix.keys[token ? 5 : 2]?.pubkey;
      if (
        !reserve?.equals(a.reserve) ||
        !ix.keys[token ? 6 : 3]?.pubkey.equals(owner)
      )
        throw Error("Bank rent account mismatch");
      return [{ address: reserve, size: 16 }];
    },
  };
}
