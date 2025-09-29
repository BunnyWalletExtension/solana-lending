import * as anchor from "@coral-xyz/anchor";
import { PublicKey, Keypair, Connection, ComputeBudgetProgram } from "@solana/web3.js";

import { SOLANA_LENDING_ACCOUNTS, SOLANA_LENDING_PROGRAM } from "/Users/mac/Desktop/BunnyWallet/Solana/solana-lending/sdk/solana_lending_sdk.ts"
import { AccountLayout, createAssociatedTokenAccount, createAssociatedTokenAccountIdempotentInstruction, createCloseAccountInstruction, createSyncNativeInstruction, createTransferInstruction, getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { BN } from "bn.js";
import { program } from "@coral-xyz/anchor/dist/cjs/native/system.js";
import { publicKey } from "@coral-xyz/anchor/dist/cjs/utils/index.js";
import { Transaction } from "@solana/web3.js";
import { VersionedTransaction } from "@solana/web3.js";
import { TransactionMessage } from "@solana/web3.js";
import { SystemProgram } from "@solana/web3.js";

let provider = anchor.AnchorProvider.env();
const solanaLendingProgram = SOLANA_LENDING_PROGRAM(provider);
const ALLOWED_TOKENS = {
    usdcMint : new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"), 
    wsolMint : new PublicKey("So11111111111111111111111111111111111111112"),
  };
const CTOKENS = {   
    csolMint : new PublicKey("9vMJfxuKxXBoEa7rM12mYLMwTacLMLDJqHozw96WQL8i"),
}
async function main() {

    const increase_priority = ComputeBudgetProgram.setComputeUnitPrice({
        microLamports: 200_000
    })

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
    
    // const addAllowedToken = await solanaLendingProgram.addAllowedToken(
    //     ALLOWED_TOKENS.wsolMint,
    // ).preInstructions([increase_priority]).rpc()   
    // console.log(addAllowedToken);  
    // const lockAllowedToken = await solanaLendingProgram.lockAllowedToken(
    //     ALLOWED_TOKENS.usdcMint,
    //     true
    // ).preInstructions([increase_priority]).rpc()
    // console.log(lockAllowedToken);
    
    // const updateJupiterFeeConfig_tx = await solanaLendingProgram.updateJupiterFeeConfig(
    //     new BN(500),
    //     new BN(1000),
    //     new BN(0)
    // ).preInstructions([increase_priority]).rpc()
    // console.log(updateJupiterFeeConfig_tx);

    // const updateSaveFeeConfig_tx = await solanaLendingProgram.updateSaveFeeConfig(
    //     new BN(500),
    //     new BN(1000),
    //     new BN(0)
    // ).preInstructions([increase_priority]).rpc()
    // console.log(updateSaveFeeConfig_tx);

    // const updateWasabiFeeConfig_tx = await solanaLendingProgram.updateWasabiFeeConfig(
    //     new BN(500),
    //     new BN(1000),
    //     new BN(0)
    // ).preInstructions([increase_priority]).rpc()
    // console.log(updateWasabiFeeConfig_tx);

    //  const initSmartWallet_tx = await solanaLendingProgram.initSmartWallet(
    //     //new PublicKey("2rBBY4bkz2xNazEGa1HAaQ6KvVVjT7Ajto1Y2BHkP7x5")
    // ).preInstructions([increase_priority]).rpc()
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
    // // 4. Gửi tx    
    // const sig = await provider.sendAndConfirm(tx);
    // console.log("Nạp 1_000_000 lamports vào WSOL ATA:", sig);
    // const deposit_tx = await solanaLendingProgram.depositToSamartWallet(
    //     // provider.publicKey,
    //     ALLOWED_TOKENS.usdcMint,
    //     //new BN(1000),

    // ).preInstructions([increase_priority]).rpc()
    // console.log(deposit_tx);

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
    
    // const userDepositToJupiter_tx = await solanaLendingProgram.userDepositToJupiter(
    //     ALLOWED_TOKENS.usdcMint
    // ).preInstructions([increase_priority]).rpc()
    // console.log(userDepositToJupiter_tx);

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
    
    // try {
    //    const botDepositToJupiter_tx = await solanaLendingProgram.botDepositToJupiter(
    //     provider.publicKey,
    //     ALLOWED_TOKENS.usdcMint
    // ).preInstructions([increase_priority]).rpc()
    // console.log(botDepositToJupiter_tx);

    //     } catch (err: any) {
    //     console.error("❌ InitSmartWallet failed:", err);
    //     if (err.logs) {
    //         console.error("Program logs:", err.logs);
    //     }
    //     if (err.error && err.error.errorMessage) {
    //         console.error("Anchor Error:", err.error.errorMessage);
    //     }
    //     throw err;
    // }

    // const userDepositToJSave_tx = await solanaLendingProgram.userDepositToSave(
    //     ALLOWED_TOKENS.wsolMint,
    // ).preInstructions([increase_priority]).rpc()
    // console.log(userDepositToJSave_tx);

    // const userWithdrawFromSave_tx = await solanaLendingProgram.userWithdrawFromSave(
    //     ALLOWED_TOKENS.wsolMint,
    // ).preInstructions([increase_priority]).rpc()
    // console.log(userWithdrawFromSave_tx);


//     const balance_beforce = await provider.connection.getTokenAccountBalance(new PublicKey("FZ9eTMZXb64Eirm4Sky5gqV3uxntYpwqz15X8a9x2YNW"))
//     console.log(balance_beforce);
    
//     const ix = await solanaLendingProgram.userWithdrawFromSave(
//         ALLOWED_TOKENS.wsolMint,
//     ).instruction()
    
//     console.log(ix);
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

//    // console.log("Simulate result:", simResult);
    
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

    // const botDepositToSave_tx = await solanaLendingProgram.botDepositToSave(
    //     provider.publicKey,
    //     ALLOWED_TOKENS.wsolMint
    // ).preInstructions([increase_priority]).rpc()
    // console.log(botDepositToSave_tx);

    //  const botWithdrawFromSave_tx = await solanaLendingProgram.botWithdrawFromSave(
    //     provider.publicKey,
    //     ALLOWED_TOKENS.wsolMint
    // ).preInstructions([increase_priority]).rpc()
    // console.log(botWithdrawFromSave_tx);


    const balance_beforce = await provider.connection.getTokenAccountBalance(new PublicKey("FZ9eTMZXb64Eirm4Sky5gqV3uxntYpwqz15X8a9x2YNW"))
    console.log(balance_beforce);

    const ix = await solanaLendingProgram.userWithdrawFromSave(
        ALLOWED_TOKENS.wsolMint,
    ).instruction()

    console.log(ix);
    const latestBlockhash = await provider.connection.getLatestBlockhash();

    const message = new TransactionMessage({
        payerKey: provider.publicKey,
        recentBlockhash: latestBlockhash.blockhash,
        instructions: [ix],
    }).compileToV0Message();

    // Chuyển thành VersionedTransaction
    const tx = new VersionedTransaction(message);

    tx.sign([provider.wallet.payer]);
    // Simulate
   const simResult = await provider.connection.simulateTransaction(tx, {
    replaceRecentBlockhash: false,
    sigVerify: true, // quan trọng
    accounts: {
        encoding: "base64",
        addresses: [
        "FZ9eTMZXb64Eirm4Sky5gqV3uxntYpwqz15X8a9x2YNW",
        ],
    },
    });

   // console.log("Simulate result:", simResult);
    
}

main()
