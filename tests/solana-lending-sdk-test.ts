import * as anchor from "@coral-xyz/anchor";
import { PublicKey, Keypair, Connection, ComputeBudgetProgram, sendAndConfirmTransaction } from "@solana/web3.js";

import { SOLANA_LENDING_ACCOUNTS, SOLANA_LENDING_PROGRAM } from "/Users/mac/Desktop/BunnyWallet/Solana/solana-lending/sdk/solana_lending_sdk.ts"
import { AccountLayout, ASSOCIATED_TOKEN_PROGRAM_ID, createAssociatedTokenAccount, createAssociatedTokenAccountIdempotentInstruction, createCloseAccountInstruction, createSyncNativeInstruction, createTransferInstruction, getAccount, getAssociatedTokenAddress, getAssociatedTokenAddressSync, getMint, getOrCreateAssociatedTokenAccount, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { BN } from "bn.js";
import { program } from "@coral-xyz/anchor/dist/cjs/native/system.js";
import { publicKey } from "@coral-xyz/anchor/dist/cjs/utils/index.js";
import { Transaction } from "@solana/web3.js";
import { TransactionMessage } from "@solana/web3.js";
import { SystemProgram } from "@solana/web3.js";
import { VersionedTransaction } from "@solana/web3.js";
import { SolendActionCore } from "@solendprotocol/solend-sdk";
const ALLOWED_TOKENS = {
    usdcMint : new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"), 
    wsolMint : new PublicKey("So11111111111111111111111111111111111111112"),
    usdsMint : new PublicKey("USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA"),
    usdeMint : new PublicKey("DEkqHyPN7GMRJ5cArtQFAWefqbZb33Hyf6s5iCwjEonT"),
    usdtMint : new PublicKey("Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"),
    usdgMint : new PublicKey("2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH")
};
async function swapToken(
    amountIn: number,
    slippage: number,
    dexes?: string
) {
    try {
        const params: any = {
    inputMint: 'So11111111111111111111111111111111111111112', // SOL
    outputMint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
    amount: amountIn,
    slippageBps: parseInt((slippage * 100).toString()),
    restrictIntermediateTokens: true,
  };
  if (dexes) params['dexes'] = dexes;

  const paramsString = new URLSearchParams(params).toString();

  // Quote
  const quoteResponse = await (
    await fetch(`https://lite-api.jup.ag/swap/v1/quote?${paramsString}`)
  ).json();

  // Swap
  const swapResponse: any = await (
    await fetch("https://lite-api.jup.ag/swap/v1/swap", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        quoteResponse,
        userPublicKey: provider.wallet.publicKey.toString(),
        wrapAndUnwrapSol: false,
        dynamicComputeUnitLimit: true,
        dynamicSlippage: true,
        prioritizationFeeLamports: {
          priorityLevelWithMaxLamports: {
            maxLamports: 1000000,
            priorityLevel: "veryHigh",
          },
        },
      }),
    })
  ).json();

  // Deserialize transaction
  const transactionBase64 = swapResponse.swapTransaction;
  console.log(swapResponse);
  
  const transaction = VersionedTransaction.deserialize(
    Buffer.from(transactionBase64, "base64")
  );

  // 🔥 Quan trọng: sign bằng wallet
  const signedTx = await provider.wallet.signTransaction(transaction);

  // Gửi transaction
  const sig = await provider.connection.sendRawTransaction(
    signedTx.serialize(),
    { skipPreflight: false, maxRetries: 3 }
  );

  console.log("✅ Swap Sig:", sig);
  return sig;
    } catch (err: any) {
        throw err;
    }
}
let provider = anchor.AnchorProvider.env();
const solanaLendingProgram = SOLANA_LENDING_PROGRAM(provider);
const CTOKENS = {   
    csolMint : new PublicKey("9vMJfxuKxXBoEa7rM12mYLMwTacLMLDJqHozw96WQL8i"),
}
async function main() {

    const modifyComputeUnits = ComputeBudgetProgram.setComputeUnitLimit({
        units: 1_400_000, 
    });

    const addPriorityFee = ComputeBudgetProgram.setComputeUnitPrice({
        microLamports: 1, 
    });
   // console.log(await solanaLendingProgram.config());
    
    // const test = await SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey);
    // console.log(test);
    // const field: any = {
    //     botServer : provider.publicKey,
    //     feeWallet : provider.publicKey,
    //   };
    // const config_tx = await solanaLendingProgram.configure(
    //     field
    // ).preInstructions([increase_priority]).rpc()
    // console.log(config_tx);
    
    // const addAllowedToken = await solanaLendingProgram.addJupiterAllowedToken(
    //     ALLOWED_TOKENS.usdcMint,
    // ).preInstructions([modifyComputeUnits]).rpc()   
    // console.log(addAllowedToken);  
    // const addAllowedToken2 = await solanaLendingProgram.addJupiterAllowedToken(
    //     ALLOWED_TOKENS.usdtMint,
    // ).preInstructions([modifyComputeUnits]).rpc()   
    // console.log(addAllowedToken2); 

    // const addAllowedToken3 = await solanaLendingProgram.addSaveAllowedToken(
    //     ALLOWED_TOKENS.usdcMint,
    // ).preInstructions([modifyComputeUnits]).rpc()   
    // console.log(addAllowedToken3);  
    // const addAllowedToken4= await solanaLendingProgram.addSaveAllowedToken(
    //     ALLOWED_TOKENS.usdtMint,
    // ).preInstructions([modifyComputeUnits]).rpc()   
    // console.log(addAllowedToken4); 
    // const addAllowedToken5= await solanaLendingProgram.addSaveAllowedToken(
    //     ALLOWED_TOKENS.wsolMint,
    // ).preInstructions([modifyComputeUnits]).rpc()   
    // console.log(addAllowedToken5); 

    // const lockAllowedToken = await solanaLendingProgram.lockAllowedToken(
    //     ALLOWED_TOKENS.usdcMint,
    //     true
    // ).preInstructions([modifyComputeUnits]).rpc()
    // console.log(lockAllowedToken);
    
    // const updateJupiterFeeConfig_tx = await solanaLendingProgram.updateJupiterFeeConfig(
    //     new BN(500),
    //     new BN(1000),
    // ).preInstructions([modifyComputeUnits]).rpc()
    // console.log(updateJupiterFeeConfig_tx);

    // const updateSaveFeeConfig_tx = await solanaLendingProgram.updateSaveFeeConfig(
    //     new BN(500),
    //     new BN(1000),
    // ).preInstructions([modifyComputeUnits]).rpc()
    // console.log(updateSaveFeeConfig_tx);

    // const updateWasabiFeeConfig_tx = await solanaLendingProgram.updateWasabiFeeConfig(
    //     new BN(500),
    //     new BN(1000),
    //     new BN(0)
    // ).preInstructions([increase_priority]).rpc()
    // console.log(updateWasabiFeeConfig_tx);

    // const initSmartWallet_tx = await solanaLendingProgram.initSmartWallet(
    // ).preInstructions([modifyComputeUnits]).rpc()
    // console.log(initSmartWallet_tx);

    // let wsolAta = await SOLANA_LENDING_ACCOUNTS.userAta(
    //     provider.publicKey,
    //     ALLOWED_TOKENS.wsolMint,
    //     false,
    // )
    // const tx = new Transaction().add(
    //     SystemProgram.transfer({
    //     fromPubkey: provider.publicKey,
    //     toPubkey: wsolAta,
    //     lamports: 1_000_000,
    //     }),
    //     createSyncNativeInstruction(wsolAta)
    // );
    // // // 4. Gửi tx    
    // const sig = await provider.sendAndConfirm(tx);
    // console.log("Nạp 1_000_000 lamports vào WSOL ATA:", sig);
    // console.log(await SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey));
    
//    const ixs = await solanaLendingProgram.depositToSmartWallet(ALLOWED_TOKENS.usdcMint);

//     const tx = new Transaction().add(...ixs);

//     const sig = await provider.sendAndConfirm(tx, []);
    // const depositUSDC_tx = await solanaLendingProgram.depositToSmartWallet(
    //     ALLOWED_TOKENS.usdcMint,
    // ).preInstructions([modifyComputeUnits]).rpc()
    // console.log(depositUSDC_tx);
    // // await getOrCreateAssociatedTokenAccount(
    // //   provider.connection,
    // //   provider.wallet.payer,
    // //   ALLOWED_TOKENS.usdtMint,
    // //   SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
    // //   true,
    // // );
    // const depositUSDT_tx = await solanaLendingProgram.depositToSmartWallet(
    //     ALLOWED_TOKENS.usdtMint,
    // ).preInstructions([modifyComputeUnits]).rpc()
    // console.log(depositUSDT_tx);

    // // await getOrCreateAssociatedTokenAccount(
    // //   provider.connection,
    // //   provider.wallet.payer,
    // //   ALLOWED_TOKENS.usdsMint,
    // //   SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
    // //   true,
    // // );
    // const depositUSDS_tx = await solanaLendingProgram.depositToSmartWallet(
    //     ALLOWED_TOKENS.usdsMint,
    // ).preInstructions([modifyComputeUnits]).rpc()
    // console.log(depositUSDS_tx);

    // // await getOrCreateAssociatedTokenAccount(
    // //   provider.connection,
    // //   provider.wallet.payer,
    // //   ALLOWED_TOKENS.usdeMint,
    // //   SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
    // //   true,
    // // );
    // const depositUSDE_tx = await solanaLendingProgram.depositToSmartWallet(
    //     ALLOWED_TOKENS.usdeMint,
    // ).preInstructions([modifyComputeUnits]).rpc()
    // console.log(depositUSDE_tx);

    // console.log(
    //  await getAssociatedTokenAddress(
    //   ALLOWED_TOKENS.usdgMint,
    //   SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
    //   true,
    // ));
    // console.log(await createAssociatedTokenAccount(
    //     provider.connection,
    //     provider.wallet.payer,
    //     ALLOWED_TOKENS.usdgMint,
    //     SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
    //     undefined, // confirmOptions
    //     undefined, // programId
    //     undefined, // associatedTokenProgramId
    //     true  
    // ));
    
    // const depositUSDG_tx = await solanaLendingProgram.depositToSmartWallet(
    //     ALLOWED_TOKENS.usdgMint,
    // ).preInstructions([modifyComputeUnits]).rpc()
    // console.log(depositUSDG_tx);
    // const ix = createTransferInstruction(
    //     new PublicKey("8G21hEkP4D5w3q8X3hMQT1XejcgUeZY1ALmZBKEFhQBr"),
    //     new PublicKey("6kE9iPVAqUAhFyfdyRsLFtSgLUYYCAcNTixfF83kBmCE"),
    //     new PublicKey("9pqFQyKybAe5QyW4pjbVBRpvDY2VTabn2XrFx3Ernfo6"),
    //     1,
    // )
    // const executeInstruction_tx = await solanaLendingProgram.executeInstruction(
    //     ix
    // ).preInstructions([increase_priority]).rpc()
    // console.log(executeInstruction_tx);
    // console.log("11");
    
    // const ixs = await solanaLendingProgram.depositToJupiter(
    //     provider.publicKey,
    //     ALLOWED_TOKENS.usdcMint,
    //     new BN(100),
    // );
    // const ix = await ixs.instruction(); // 1 instruction
    // const tx = new Transaction().add(
    //     modifyComputeUnits,
    //     ix
    // );

    // //const tx = new Transaction().add(modifyComputeUnits, ...ixs.instruction());

    // const sig = await provider.sendAndConfirm(tx, []);
    // console.log(sig);

    // const userWithdrawFromJupiter = await solanaLendingProgram.userWithdrawFromJupiter(
    //     ALLOWED_TOKENS.usdcMint,
    // ).preInstructions([increase_priority]).rpc()
    // console.log(userWithdrawFromJupiter);

    // const botDepositToJupiter_tx = await solanaLendingProgram.botDepositToJupiter(
    //     provider.publicKey,
    //     ALLOWED_TOKENS.usdcMint
    // ).preInstructions([increase_priority]).rpc()
    // console.log(botDepositToJupiter_tx);

    // const botWithdrawFromJupiter_tx = await solanaLendingProgram.botWithdrawFromJupiter(
    //     provider.publicKey,
    //     ALLOWED_TOKENS.usdcMint
    // ).preInstructions([increase_priority]).rpc()
    // console.log(botWithdrawFromJupiter_tx);
    
    // const switchAgent_tx = await solanaLendingProgram.switchAgent(
    // ).preInstructions([increase_priority]).rpc()

    // console.log(switchAgent_tx);
    // console.log( await swapToken(1000, 1));
//     const mintInfo = await getMint(provider.connection,  new PublicKey("9BEcn9aPEmhSPbPQeFGjidRiEKki46fVQDyPpSQXPA2D"));
//   console.log("Decimals:", mintInfo.decimals.toString());
//   console.log("Supply:", mintInfo.supply.toString());
//   console.log("Mint authority:", mintInfo.mintAuthority?.toBase58());
//   console.log("Freeze authority:", mintInfo.freezeAuthority?.toBase58());
    // const depositToJupiter_tx = (await solanaLendingProgram.depositToJupiter(
    //     provider.publicKey,
    //     ALLOWED_TOKENS.usdcMint,
    //     new BN(10)
    // )) .preInstructions([modifyComputeUnits]) // có thể bỏ nếu không cần
    //         .rpc();
    // console.log(depositToJupiter_tx);
    
    // const depositToJupiter_tx = await depositToJupiter_ix
    //         .preInstructions([modifyComputeUnits]) // có thể bỏ nếu không cần
    //         .rpc();
    // console.log(depositToJupiter_ix);
    
    try {
        const depositToJupiter_tx = await (await solanaLendingProgram.depositToJupiter(
        provider.publicKey,
        ALLOWED_TOKENS.usdcMint,
        new BN(100)
    )) .preInstructions([modifyComputeUnits]) // có thể bỏ nếu không cần
            .rpc();
    console.log(depositToJupiter_tx);
        
        } catch (err: any) {
        console.error("❌ Failed:", err);
    }

    // const withdrawFromJupiter_tx = await solanaLendingProgram.withdrawFromJupiter(
    //     provider.publicKey,
    //     ALLOWED_TOKENS.usdcMint,
    //     new BN(100),
    // ).preInstructions([increase_priority]).rpc()
    // console.log(withdrawFromJupiter_tx);


//     const balance_beforce = await provider.connection.getTokenAccountBalance(new PublicKey("FZ9eTMZXb64Eirm4Sky5gqV3uxntYpwqz15X8a9x2YNW"))
//     console.log(balance_beforce);
    
//     const ix = await solanaLendingProgram.userWithdrawFromSave(
//         ALLOWED_TOKENS.wsolMint,
//     ).instruction()
    
//     console.log(ix);
    // const depositToJupiter_tx = await (await solanaLendingProgram.withdrawFromJupiter(
    //     provider.publicKey,
    //     ALLOWED_TOKENS.usdcMint,
    //     new BN(10)
    // )).instruction()
//      const withdrawFromSave_tx = await solanaLendingProgram.withdrawFromSave(
//         provider.publicKey,
//         ALLOWED_TOKENS.usdcMint,
//         new BN(0)
//     ).instruction()
//     console.log(withdrawFromSave_tx);
//     const latestBlockhash = await provider.connection.getLatestBlockhash();

//     const message = new TransactionMessage({
//         payerKey: provider.publicKey,
//         recentBlockhash: latestBlockhash.blockhash,
//         instructions: [withdrawFromSave_tx],
//     }).compileToV0Message();

//     // Chuyển thành VersionedTransaction
//     const tx = new VersionedTransaction(message);

//     tx.sign([provider.wallet.payer]);
//     // Simulate
//    const simResult = await provider.connection.simulateTransaction(tx, {
//     replaceRecentBlockhash: false,
//     sigVerify: true, // quan trọng
//     // accounts: {
//     //     encoding: "base64",
//     //     addresses: [
//     //     "FZ9eTMZXb64Eirm4Sky5gqV3uxntYpwqz15X8a9x2YNW",
//     //     ],
//     // },
//     });
//     const logs = simResult.value?.logs ?? [];
//     console.log("Extracted deposit_amount:", logs[logs.length -3]);

    
//     const [accountInfo] = simResult.value.accounts ?? [];
//     // const ix1 = await solanaLendingProgram.userDepsotiToSave(
//     //     ALLOWED_TOKENS.wsolMint,
//     // ).preInstructions([increase_priority]).rpc()
//     // console.log(ix1);
//     if (accountInfo) {
//         const data = Buffer.from(accountInfo.data[0], "base64");
//         const parsed = AccountLayout.decode(data);
//         console.log("amount after simulate =", parsed.amount.toString());
    // }
    // const solendWallet = await .initialize(wallet, connection);
    // const solendAction = await SolendActionCore.
    // await solendAction.sendTransactions(solendAction);
    // const botDepositToSave_tx = await solanaLendingProgram.depositToSave(
    //     provider.publicKey,
    //     ALLOWED_TOKENS.usdcMint,
    //     new BN(100),
    // ).preInstructions([modifyComputeUnits]).rpc()
    // console.log(botDepositToSave_tx);

    //  const withdrawFromSave1_tx = await solanaLendingProgram.withdrawFromSave(
    //     provider.publicKey,
    //     ALLOWED_TOKENS.usdcMint,
    //     new BN(66)
    // ).preInstructions([modifyComputeUnits]).rpc()
    // console.log(withdrawFromSave1_tx);

    
    
//     const latestBlockhash = await provider.connection.getLatestBlockhash();

//     const message = new TransactionMessage({
//         payerKey: provider.publicKey,
//         recentBlockhash: latestBlockhash.blockhash,
//         instructions: [ix],
//     }).compileToV0Message();

//     // Chuyển thành VersionedTransaction
//     const tx = new VersionedTransaction(message);

//     tx.sign([provider.wallet.payer]);
//     // Simulate
//    const simResult = await provider.connection.simulateTransaction(tx, {
//     replaceRecentBlockhash: false,
//     sigVerify: true, // quan trọng
//     accounts: {
//         encoding: "base64",
//         addresses: [
//         "FZ9eTMZXb64Eirm4Sky5gqV3uxntYpwqz15X8a9x2YNW",
//         ],
//     },
//     });

   // console.log("Simulate result:", simResult);
    



//    // swap 
//    const quoteResponse = await (
//         await fetch('https://quote-api.jup.ag/v6/quote?inputMint=So11111111111111111111111111111111111111112\
//         &outputMint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v\
//         &amount=100000000\
//         &slippageBps=50'
//         )
//     ).json();
//     interface SwapResponse {
//     swapTransaction: string;
//     }
//     const res = await fetch("https://quote-api.jup.ag/v6/swap", {
//     method: "POST",
//     headers: { "Content-Type": "application/json" },
//     body: JSON.stringify({
//         quoteResponse,
//         userPublicKey: provider.wallet.publicKey.toString(),
//         wrapAndUnwrapSol: true,
//     }),
//     });
//     const swapResponse = (await res.json()) as SwapResponse;
//     const swapTransactionBuf = Buffer.from(swapResponse.swapTransaction, "base64");
//     const transaction = VersionedTransaction.deserialize(swapTransactionBuf);
//     transaction.sign([provider.wallet.payer]);
//     // get the latest block hash
    // const latestBlockHash = await provider.connection.getLatestBlockhash();

    // // Execute the transaction
    // const rawTransaction = transaction.serialize()
    // const txid = await provider.connection.sendRawTransaction(rawTransaction, {
    // skipPreflight: true,
    // maxRetries: 2
    // });
    // await provider.connection.confirmTransaction({
    // blockhash: latestBlockHash.blockhash,
    // lastValidBlockHeight: latestBlockHash.lastValidBlockHeight,
    // signature: txid
    // });
//     console.log(`https://solscan.io/tx/${txid}`);
}

main()
