// Closed action registry: no client-supplied instruction bytes are accepted.
import BN from "bn.js";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync as ata,
  createAssociatedTokenAccountIdempotentInstruction as createAta,
  createTransferInstruction,
  getAccount,
} from "@solana/spl-token";
import {
  CpmmPoolInfoLayout,
  makeDepositCpmmInInstruction,
  getPdaPoolAuthority,
} from "@raydium-io/raydium-sdk-v2";
import { fundingUnits, FUNDING_ASSETS } from "./multi-funding-logic.mjs";
export const CPMM_PROGRAM = "CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C";
const strict = (o, keys) => {
  if (
    !o ||
    typeof o !== "object" ||
    Array.isArray(o) ||
    Object.keys(o).some((k) => !keys.includes(k))
  )
    throw Error("Unexpected action field");
};
export function createFundedTargets({ connection: c, tokens, bank }) {
  const byMint = new Map(
    Object.entries(tokens).map(([symbol, t]) => [t.mint, symbol])
  );
  async function pool(address) {
    const id = new PublicKey(address),
      info = await c.getAccountInfo(id);
    if (!info || info.owner.toBase58() !== CPMM_PROGRAM)
      throw Error("Only Raydium CPMM pools are supported");
    const p = CpmmPoolInfoLayout.decode(info.data);
    if (
      !p.mintProgramA.equals(TOKEN_PROGRAM_ID) ||
      !p.mintProgramB.equals(TOKEN_PROGRAM_ID)
    )
      throw Error("Unsupported token program or transfer extensions");
    const a = byMint.get(p.mintA.toBase58()),
      b = byMint.get(p.mintB.toBase58());
    if (!a || !b || a === b) throw Error("Unsupported pool mint pair");
    return { id, p, a, b };
  }
  return {
    async quote(owner, input) {
      if (input?.kind === "bankDeposit") {
        if (!bank) throw Error("Bank is not enabled");
        return bank.quote(owner, input);
      }
      if (input?.kind === "batchTransfer") {
        strict(input, ["kind", "transfers"]);
        if (
          !Array.isArray(input.transfers) ||
          !input.transfers.length ||
          input.transfers.length > 8
        )
          throw Error("Expected 1–8 transfers");
        const transfers = input.transfers.map((t) => {
          strict(t, ["asset", "units", "to"]);
          if (!FUNDING_ASSETS.includes(t.asset) || !fundingUnits(t.units))
            throw Error("Invalid transfer");
          const to = new PublicKey(t.to);
          if (!PublicKey.isOnCurve(to.toBytes()) || to.equals(owner))
            throw Error("Choose a different wallet recipient");
          return {
            asset: t.asset,
            units: String(fundingUnits(t.units)),
            to: to.toBase58(),
          };
        });
        return {
          kind: "batchTransfer",
          transfers,
          inputs: transfers.map(({ asset, units }) => ({ asset, units })),
          outputs: [],
        };
      }
      strict(input, ["kind", "poolId", "maxAmounts", "slippageBps"]);
      if (input.kind !== "raydiumLiquidity") throw Error("Unsupported action");
      if (
        !Number.isInteger(input.slippageBps) ||
        input.slippageBps < 0 ||
        input.slippageBps > 100
      )
        throw Error("Slippage must be 0–100 bps");
      const { id, p, a, b } = await pool(input.poolId);
      if (!Array.isArray(input.maxAmounts) || input.maxAmounts.length !== 2)
        throw Error("Provide both pool assets");
      const cap = new Map();
      for (const x of input.maxAmounts) {
        strict(x, ["asset", "units"]);
        if (
          ![a, b].includes(x.asset) ||
          cap.has(x.asset) ||
          !fundingUnits(x.units)
        )
          throw Error("Invalid pool input");
        cap.set(x.asset, fundingUnits(x.units));
      }
      const [va, vb] = await Promise.all([
        getAccount(c, p.vaultA),
        getAccount(c, p.vaultB),
      ]);
      if (!va.mint.equals(p.mintA) || !vb.mint.equals(p.mintB))
        throw Error("Pool vault mint mismatch");
      const reserveA =
          va.amount -
          BigInt(p.protocolFeesMintA.toString()) -
          BigInt(p.fundFeesMintA.toString()) -
          BigInt(p.creatorFeesMintA.toString()),
        reserveB =
          vb.amount -
          BigInt(p.protocolFeesMintB.toString()) -
          BigInt(p.fundFeesMintB.toString()) -
          BigInt(p.creatorFeesMintB.toString()),
        supply = BigInt(p.lpAmount.toString());
      if (reserveA <= 0n || reserveB <= 0n || supply <= 0n)
        throw Error("Pool has no usable liquidity");
      const la = (cap.get(a) * supply) / reserveA,
        lb = (cap.get(b) * supply) / reserveB,
        lp = ((la < lb ? la : lb) * BigInt(10000 - input.slippageBps)) / 10000n;
      if (lp <= 0n) throw Error("Amounts too small for LP mint");
      return {
        kind: "raydiumLiquidity",
        poolId: id.toBase58(),
        programId: CPMM_PROGRAM,
        mintA: p.mintA.toBase58(),
        mintB: p.mintB.toBase58(),
        assetA: a,
        assetB: b,
        lpMint: p.mintLp.toBase58(),
        lpUnits: String(lp),
        slippageBps: input.slippageBps,
        inputs: [
          { asset: a, units: String(cap.get(a)) },
          { asset: b, units: String(cap.get(b)) },
        ],
        outputs: [
          {
            mint: p.mintLp.toBase58(),
            account: ata(p.mintLp, owner).toBase58(),
            minimumUnits: String(lp),
          },
        ],
      };
    },
    async instructions(owner, quote) {
      if (quote.kind === "bankDeposit") {
        if (!bank) throw Error("Bank is not enabled");
        return bank.instructions(owner, quote);
      }
      if (quote.kind === "batchTransfer") {
        const ixs = [];
        for (const t of quote.transfers) {
          const n = fundingUnits(t.units),
            to = new PublicKey(t.to);
          if (t.asset === "SOL")
            ixs.push(
              SystemProgram.transfer({
                fromPubkey: owner,
                toPubkey: to,
                lamports: n,
              })
            );
          else {
            const mint = new PublicKey(tokens[t.asset].mint),
              dest = ata(mint, to);
            ixs.push(
              createAta(owner, dest, to, mint),
              createTransferInstruction(ata(mint, owner), dest, owner, n)
            );
          }
        }
        return ixs;
      }
      if (quote.kind !== "raydiumLiquidity")
        throw Error("Unsupported reviewed action");
      const { p } = await pool(quote.poolId);
      if (
        p.mintA.toBase58() !== quote.mintA ||
        p.mintB.toBase58() !== quote.mintB ||
        p.mintLp.toBase58() !== quote.lpMint
      )
        throw Error("Pool identity changed");
      const caps = new Map(quote.inputs.map((i) => [i.asset, i.units])),
        lp = ata(p.mintLp, owner),
        authority = getPdaPoolAuthority(new PublicKey(CPMM_PROGRAM)).publicKey;
      return [
        createAta(owner, lp, owner, p.mintLp),
        makeDepositCpmmInInstruction(
          new PublicKey(CPMM_PROGRAM),
          owner,
          authority,
          new PublicKey(quote.poolId),
          lp,
          ata(p.mintA, owner),
          ata(p.mintB, owner),
          p.vaultA,
          p.vaultB,
          p.mintA,
          p.mintB,
          p.mintLp,
          new BN(quote.lpUnits),
          new BN(caps.get(quote.assetA)),
          new BN(caps.get(quote.assetB))
        ),
      ];
    },
  };
}
