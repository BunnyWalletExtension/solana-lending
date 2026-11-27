import { randomUUID } from "node:crypto";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import {
  getAssociatedTokenAddressSync as ata,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction as createAta,
  createInitializeAccount3Instruction,
  createTransferInstruction,
  createCloseAccountInstruction,
  getAccount,
  ACCOUNT_SIZE,
} from "@solana/spl-token";
import {
  swapBaseInAutoAccount,
  ALL_PROGRAM_ID,
} from "@raydium-io/raydium-sdk-v2";
import BN from "bn.js";
import { assertSpendPlan } from "./spend-logic.mjs";
import {
  SWAP_DECIMALS,
  swapAmount,
  validateSwapInput,
  checkedQuote,
} from "./swap-logic.mjs";
const native = "So11111111111111111111111111111111111111112";
const mints = {
  SOL: native,
  WSOL: native,
  USDC: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  USDT: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
};
const quotes = new Map(),
  poolCache = new Map();
async function remote(url) {
  const r = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw Error("Raydium quote service is unavailable");
  return r.json();
}
export function createSwapAdapter({
  connection: c,
  spend,
  clock = Date.now,
  sponsored = false,
}) {
  async function balance(owner, asset) {
    if (asset === "SOL") return BigInt(await c.getBalance(owner));
    try {
      return (await getAccount(c, ata(new PublicKey(mints[asset]), owner)))
        .amount;
    } catch (e) {
      if (e.name === "TokenAccountNotFoundError") return 0n;
      throw e;
    }
  }
  async function quote(body) {
    const n = validateSwapInput(body),
      owner = new PublicKey(body.owner),
      inputMint = mints[body.inputAsset],
      outputMint = mints[body.outputAsset];
    // Native SOL stays available for fees; token shortfalls can be redeemed atomically.
    const [available, sol] = await Promise.all([
      balance(owner, body.inputAsset),
      c.getBalance(owner),
    ]);
    const funding = spend ? await spend.plan(owner, body.inputAsset, n) : null;
    if (
      (!funding && available < n) ||
      (body.inputAsset === "SOL" &&
        available - n < (sponsored ? 0n : 20000000n))
    )
      throw Error(
        "Not enough available balance; keep 0.02 SOL for fees and account setup"
      );
    if (!sponsored && sol < 20000000)
      throw Error("Keep at least 0.02 SOL for fees and account setup");
    let response = null,
      q = null;
    if (inputMint !== outputMint) {
      response = await remote(
        `https://transaction-v1.raydium.io/compute/swap-base-in?inputMint=${inputMint}&outputMint=${outputMint}&amount=${n}&slippageBps=${body.slippageBps}&txVersion=V0`
      );
      q = checkedQuote(response, {
        inputMint,
        outputMint,
        inputUnits: n,
        slippageBps: body.slippageBps,
      });
    }
    for (const [id, r] of quotes) if (r.expiresAt < clock()) quotes.delete(id);
    if (quotes.size >= 100) throw Error("Too many pending swap quotes");
    const result = {
      id: randomUUID(),
      owner: owner.toBase58(),
      inputAsset: body.inputAsset,
      outputAsset: body.outputAsset,
      inputAmount: swapAmount(n, SWAP_DECIMALS[body.inputAsset]),
      inputUnits: String(n),
      outputAmount: swapAmount(
        q ? BigInt(q.outputAmount) : n,
        SWAP_DECIMALS[body.outputAsset]
      ),
      minimumReceived: swapAmount(
        q ? BigInt(q.otherAmountThreshold) : n,
        SWAP_DECIMALS[body.outputAsset]
      ),
      slippageBps: body.slippageBps,
      priceImpactPct: q?.priceImpactPct ?? null,
      provider: q
        ? "Raydium"
        : body.inputAsset === "SOL"
        ? "Wrap SOL"
        : "Unwrap SOL",
      network: "local-surfpool",
      funding: funding ? spend.view(funding) : undefined,
      expiresAt: clock() + 30000,
      route: q ? q.routePlan.map((r) => r.poolId) : [],
      poolFees: q
        ? q.routePlan.map((r) => ({ amount: r.feeAmount, mint: r.feeMint }))
        : [],
    };
    quotes.set(result.id, { ...result, response, plan: funding, used: false });
    return result;
  }
  function record(id, owner) {
    const r = quotes.get(id);
    if (!r || r.used || r.expiresAt <= clock())
      throw Error("Quote expired. Get a new quote.");
    if (r.owner !== owner.toBase58())
      throw Error("Quote belongs to a different wallet");
    return r;
  }
  async function build(id, owner) {
    const r = record(id, owner),
      n = BigInt(r.inputUnits),
      inputMint = new PublicKey(mints[r.inputAsset]),
      outputMint = new PublicKey(mints[r.outputAsset]);
    const [available, sol] = await Promise.all([
      balance(owner, r.inputAsset),
      c.getBalance(owner),
    ]);
    const funding = spend ? await spend.plan(owner, r.inputAsset, n) : null;
    if (funding && r.plan) assertSpendPlan(r.plan, funding);
    if (
      (!funding && available < n) ||
      (!sponsored && sol < 20000000) ||
      (r.inputAsset === "SOL" && available - n < (sponsored ? 0n : 20000000n))
    )
      throw Error("Balance changed. Get a new quote.");
    const ixs = funding ? await spend.instructions(owner, funding) : [],
      cleanup = [];
    const rent = await c.getMinimumBalanceForRentExemption(ACCOUNT_SIZE);
    async function temporaryNative(amount) {
      const seed = randomUUID().replaceAll("-", "");
      const address = await PublicKey.createWithSeed(
        owner,
        seed,
        TOKEN_PROGRAM_ID
      );
      ixs.push(
        SystemProgram.createAccountWithSeed({
          fromPubkey: owner,
          newAccountPubkey: address,
          basePubkey: owner,
          seed,
          lamports: rent + Number(amount),
          space: ACCOUNT_SIZE,
          programId: TOKEN_PROGRAM_ID,
        }),
        createInitializeAccount3Instruction(
          address,
          inputMint.toBase58() === native ? inputMint : outputMint,
          owner
        )
      );
      cleanup.push(createCloseAccountInstruction(address, owner, owner));
      return address;
    }
    const source =
      r.inputAsset === "SOL" ? await temporaryNative(n) : ata(inputMint, owner);
    const destination =
      r.outputAsset === "SOL"
        ? await temporaryNative(0n)
        : ata(outputMint, owner);
    if (r.outputAsset !== "SOL")
      ixs.push(createAta(owner, destination, owner, outputMint));
    if (inputMint.equals(outputMint))
      ixs.push(createTransferInstruction(source, destination, owner, n));
    else {
      const ids = r.response.data.routePlan.map((x) => x.poolId),
        missing = ids.filter((x) => !poolCache.has(x));
      if (missing.length) {
        const data = await remote(
          "https://api-v3.raydium.io/pools/key/ids?ids=" + missing.join(",")
        );
        if (!data.success || !Array.isArray(data.data))
          throw Error("Swap pool information unavailable");
        for (const pool of data.data) if (pool) poolCache.set(pool.id, pool);
      }
      const poolKeys = ids.map((x) => poolCache.get(x));
      if (poolKeys.some((x) => !x)) throw Error("A swap pool is unavailable");
      // Build locally with the fixed Raydium router. No unsigned HTTP transaction is trusted.
      ixs.push(
        swapBaseInAutoAccount({
          programId: ALL_PROGRAM_ID.Router,
          wallet: owner,
          amount: new BN(r.inputUnits),
          inputAccount: source,
          outputAccount: destination,
          routeInfo: r.response,
          poolKeys,
        })
      );
    }
    ixs.push(...cleanup);
    record(id, owner);
    const review = Object.fromEntries(
      [
        "inputAsset",
        "outputAsset",
        "inputAmount",
        "inputUnits",
        "outputAmount",
        "minimumReceived",
        "slippageBps",
        "provider",
        "route",
      ].map((k) => [k, r[k]])
    );
    return {
      review,
      funding:
        funding && (funding.fromEarn > 0n || funding.fromBank > 0n)
          ? spend.view(funding)
          : undefined,
      instructions: ixs,
      expiresAt: r.expiresAt,
      lookupKey: [
        "swap",
        owner.toBase58(),
        r.inputAsset,
        r.outputAsset,
        funding?.protocol || "",
        funding?.fromEarn > 0n ? "earn" : "wallet",
        funding?.fromBank > 0n ? "bank" : "",
        ...r.route,
      ].join(":"),
    };
  }
  return {
    quote,
    build,
    consume(id, owner) {
      record(id, owner).used = true;
    },
  };
}
