import * as anchor from "@coral-xyz/anchor";
import { Program, Wallet } from "@coral-xyz/anchor";
import type { SolanaLending } from '../target/types/solana_lending.ts';
import type { TimeLockedWallet } from '/Users/mac/Desktop/BunnyWallet/Solana/solana-lending/tests/time_lock_wallet/time_locked_wallet.ts';
import fs from 'fs';
import path from 'path';
import {
  PublicKey,
  Keypair,
  SystemProgram,
  LAMPORTS_PER_SOL,
  Transaction,
  sendAndConfirmTransaction,
  Connection,
  clusterApiUrl,
} from "@solana/web3.js";
import {
  createMint,
  mintTo,
  getAccount,
  getOrCreateAssociatedTokenAccount,
  createSyncNativeInstruction,
  TOKEN_PROGRAM_ID,
  createTransferInstruction,
  AccountLayout,
} from "@solana/spl-token";
import {
  getDepositIx,
  getDepositContext,
  getWithdrawIx,
  getWithdrawContext,
} from "@jup-ag/lend/earn";
import { BN } from "bn.js";
// import { program } from "@coral-xyz/anchor/dist/cjs/native/system.js";
import { publicKey } from "@coral-xyz/anchor/dist/cjs/utils/index.js";
import { initLendingMarketInstruction, SolendActionCore } from "@solendprotocol/solend-sdk";
import type { Lending } from "../sdk/protocol/jupiter/jupiter-lend.ts";
import { TransactionInstruction } from "@solana/web3.js";
import type { AccountMeta } from "@solana/web3.js";
// const TransactionInstruction = web3;

function normalizeRemainingAccounts(
  ix: TransactionInstruction,
  bankSmartWallet : PublicKey
) : AccountMeta[] {
  console.log(bankSmartWallet);
  
  let remainingAccounts = ix.keys.map(acc => ({
    pubkey: acc.pubkey,
    isSigner: acc.isSigner,
    isWritable: acc.isWritable,
  }));

  remainingAccounts.push({
    pubkey: ix.programId,
    isSigner: false,
    isWritable: false
  },)

  remainingAccounts = remainingAccounts.map(acc => {
    if (acc.pubkey.equals(bankSmartWallet) && acc.isSigner) {
      return {
        ...acc,
        isSigner: false,   
        isWritable: true, 
      };
    }
    return acc;
  });
  return remainingAccounts;
}

describe('Solana Lending', function() {
  let program : Program<SolanaLending>;
  let provider = anchor.AnchorProvider.env();   

  let authority : Wallet;
  let feeWallet : Wallet;
  let botServer : Wallet;  
  let user1 : Wallet;
  let user2 : PublicKey;

  let feeWalletUsdcAta : PublicKey;
  let feeWalletWsolAta : PublicKey;
  let bankSmartWalletUsdcAta : PublicKey;
  let bankSmartWalletWsolAta : PublicKey;
  let user1UsdcAta : PublicKey;
  let user1WsolAta : PublicKey;
  let user2UsdcAta : PublicKey;

  let configPda : PublicKey;
  let positionInfoPda : PublicKey;
  let smartWalletPda : PublicKey;
  let bankSmartWalletPda : PublicKey;
  let allowedTokenPda : PublicKey;

  const CONFIG_SEED = "CONFIG";
  const POSITION_INFO_SEED = "POSITION_INFO";
  const SMART_WALLET_SEED = "SMART_WALLET";
  const BANK_SMART_WALLET_SEED = "BANK_SMART_WALLET";
  const ALLOWED_TOKEN_SEED = "ALLOWED_TOKEN";
  const FEE_CONFIG_SEED = "FEE_CONFIG";

  // Jupiter
  let JupiterFeeConfigPda : PublicKey;
  const JUPITER_LEND_SEED = "JUPITER_LEND";
  const JUPITER_LENDING_PROGRAM = new PublicKey("7tjE28izRUjzmxC1QNXnNwcc4N82CNYCexf3k8mw67s3");
  const JUPITER_FEE_WALLET = new PublicKey("Fa6Ysa52FzLUYveWA8ZTcVNraYrEqvnwkUkrAjEVo15z");
  const JUPITER_SIMPLE_EARN_PERFORMANCE_FEE_PERCENT = 500; //5%
  const JUPITER_PRO_EARN_PERFORMANCE_FEE_PERCENT = 1000;
  const JUPITER_MANAGEMENT_FEE = 0;

  const ALLOWED_TOKENS = {
    usdcMint : new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"), 
    wsolMint : new PublicKey("So11111111111111111111111111111111111111112"),
  };

  before(async function() {
    this.timeout(0);

    anchor.setProvider(provider);
    //const idlPath = path.resolve('./target/idl/solana_lending.json');
    //const idlPath = path.resolve('/Users/mac/Desktop/BunnyWallet/Solana/solana-lending/tests/idl/jupiter-lend.json');
    const idl = JSON.parse(fs.readFileSync(path.resolve('./target/idl/solana_lending.json'), 'utf-8')); 
    program = new Program(idl as any, provider)

    authority = provider.wallet as any;
    feeWallet = provider.wallet as any; 
    botServer = provider.wallet as any;

    user1 = provider.wallet as any;
    user2 = new PublicKey("F7j1mwrkEo2Ssysmmuv8cwy6WCwG9umyfCp8iXpQ9qi8");

    [configPda] = PublicKey.findProgramAddressSync(
      [Buffer.from(CONFIG_SEED)],
      program.programId
    );

    [positionInfoPda] = PublicKey.findProgramAddressSync(
      [Buffer.from(POSITION_INFO_SEED), authority.publicKey.toBuffer(), ALLOWED_TOKENS.usdcMint.toBuffer()],
      program.programId
    );

    [smartWalletPda] = PublicKey.findProgramAddressSync(
      [Buffer.from(SMART_WALLET_SEED), authority.publicKey.toBuffer()],
      program.programId
    );

    [bankSmartWalletPda] = PublicKey.findProgramAddressSync(
      [Buffer.from(BANK_SMART_WALLET_SEED), authority.publicKey.toBuffer()],
      program.programId
    );

    [allowedTokenPda] = PublicKey.findProgramAddressSync(
      [Buffer.from(ALLOWED_TOKEN_SEED), ALLOWED_TOKENS.usdcMint.toBuffer()],
      program.programId
    );

    [JupiterFeeConfigPda] = PublicKey.findProgramAddressSync(
      [Buffer.from(JUPITER_LEND_SEED), Buffer.from(FEE_CONFIG_SEED)],
      program.programId
    );

    // feeWalletUsdcAta = (await getOrCreateAssociatedTokenAccount(
    //   provider.connection,
    //   authority.payer,
    //   ALLOWED_TOKENS.usdcMint,
    //   JUPITER_FEE_WALLET,
    //   true,
    // )).address;
    
    feeWalletWsolAta = (await getOrCreateAssociatedTokenAccount(
      provider.connection,
      authority.payer,
      ALLOWED_TOKENS.wsolMint,
      JUPITER_FEE_WALLET,
      true,
    )).address;

    bankSmartWalletUsdcAta = (await getOrCreateAssociatedTokenAccount(
      provider.connection,
      authority.payer,
      ALLOWED_TOKENS.usdcMint,
      bankSmartWalletPda,
      true,
    )).address;

    bankSmartWalletWsolAta = (await getOrCreateAssociatedTokenAccount(
      provider.connection,
      authority.payer,
      ALLOWED_TOKENS.wsolMint,
      bankSmartWalletPda,
      true,
    )).address;

    user1UsdcAta = (await getOrCreateAssociatedTokenAccount(
      provider.connection,
      authority.payer,
      ALLOWED_TOKENS.usdcMint,
      user1.publicKey,
      true,
    )).address;

    user1WsolAta = (await getOrCreateAssociatedTokenAccount(
      provider.connection,
      authority.payer,
      ALLOWED_TOKENS.wsolMint,
      user1.publicKey,
      true,
    )).address;

    user2UsdcAta = (await getOrCreateAssociatedTokenAccount(
      provider.connection,
      authority.payer,
      ALLOWED_TOKENS.usdcMint,
      user2,
      true,   
    )).address;
  });

  // Protocol Functions
  // //describe("Protocol Functions", function () {
    
  // //   //init 
  // //   it("Should initialize the contract", async function () {
  // //     this.timeout(0);

  // //     const tx = await program.methods.
  // //       initialize(
  // //         botServer.publicKey,
  // //         botServer.publicKey,
  // //     ).accountsPartial({
  // //         config: configPda,
  // //         authority: authority.publicKey,
  // //         systemProgram: SystemProgram.programId,
  // //     }).rpc();

  // //     console.log("Initialization transaction signature", tx);
  // //     const config = await program.account.config.fetch(configPda);
  // //     console.log("Config:", config);
  // //   });

  // //  // configure
  // //   it("Should configure the contract", async function () {
  // //     this.timeout(0);
  // //     const field: any = {
  // //       botServer : botServer.publicKey,
  // //       feeWallet : botServer.publicKey,
  // //     };
  // //     const tx = await program.methods.
  // //       configure(field).accountsPartial({
  // //         config: configPda,
  // //         authority: authority.publicKey,
  // //     }).rpc();

  // //     console.log("Configuration transaction signature", tx);
  // //     const config = await program.account.config.fetch(configPda);
  // //     console.log("Config:", config);
    
  // //     //assert.ok(config.performanceFeePercent.toNumber() === NEW_PERFORMANCE_FEE_PERCENT);
  // //   });

  //   // //add allowed token
  //   // it("Should add allowed token", async function () {
  //   //   this.timeout(0);
 
  //   //   const tx = await program.methods.
  //   //     addAllowedToken(
  //   //   ).accountsPartial({
  //   //     config: configPda,
  //   //     allowedToken: allowedTokenPda,
  //   //     authority: authority.publicKey,
  //   //     tokenMint : ALLOWED_TOKENS.usdcMint,
  //   //     systemProgram: SystemProgram.programId,
  //   //   }).rpc();  
    
  //   //   console.log("Add Allowed Token transaction signature", tx);
  //   //   const allowedToken = await program.account.allowedToken.fetch(allowedTokenPda);
  //   //   console.log("Allowed Token:", allowedToken);
  //   // //   //assert.ok(allowedToken.tokenMint.equals(ALLOWED_TOKENS.usdcMint));
  //   // });

  //   //lock allowed token
  //   // it("Should lock allowed token", async function () {
  //   //   this.timeout(0);

  //   //   const tx = await program.methods.
  //   //     lockAllowedToken(
  //   //     true,
  //   //   ).accountsPartial({
  //   //     config: configPda,
  //   //     allowedToken: allowedTokenPda,
  //   //     authority: authority.publicKey,
  //   //     tokenMint : ALLOWED_TOKENS.usdcMint,
  //   //     tokenProgram : anchor.utils.token.TOKEN_PROGRAM_ID,
  //   //   }).rpc();   
  
  //   //   console.log("Lock Allowed Token transaction signature", tx);
  //   //   const allowedToken = await program.account.allowedToken.fetch(allowedTokenPda);
  //   //   console.log("Allowed Token:", allowedToken);
  //   //   //assert.ok(allowedToken.isLocked === true);
  //   // });

  //   // it("Should update Jupiter fee config", async function () {
  //   //   this.timeout(0);

  //   //   const tx = await program.methods.
  //   //   updateJupiterFeeConfig(
  //   //     new BN(JUPITER_SIMPLE_EARN_PERFORMANCE_FEE_PERCENT),
  //   //     new BN(JUPITER_PRO_EARN_PERFORMANCE_FEE_PERCENT),
  //   //     new BN(JUPITER_MANAGEMENT_FEE)
  //   //   ).accountsPartial({
  //   //     config: configPda,
  //   //     feeConfig : JupiterFeeConfigPda,
  //   //     authority: authority.publicKey,
  //   //     systemProgram : SystemProgram.programId
  //   //   }).rpc();   

  //   //   console.log("Lock Allowed Token transaction signature", tx);
  //   //   const allowedToken = await program.account.allowedToken.fetch(allowedTokenPda);
  //   //   console.log("Allowed Token:", allowedToken);
  //   // });
  // });



  // // User Functions
  describe("User Functions", function () {

    // init smart wallet
    // it("Should initialize smart wallet", async function () {
    //   this.timeout(0);

    //   const tx = await program.methods.
    //     initSmartWallet(
    //   ).accountsPartial({
    //       config: configPda,
    //       smartWallet: smartWalletPda,
    //       bankSmartWallet: bankSmartWalletPda,
    //       user : user1.publicKey,
    //       systemProgram: SystemProgram.programId,
    //   }).rpc();
    //   console.log("Init Smart Wallet transaction signature", tx);
    //   const smartWallet = await program.account.smartWallet.fetch(smartWalletPda);
    //   console.log("Smart Wallet:", smartWallet);
    //   //assert.ok(smartWallet.authority.equals(user1.publicKey));
    // });

    // deposit tokens 
    // it ("Should deposit spl_tokens", async function() {
    //   this.timeout(0);

    //   const depositAmount = 2_000_000; // 1 USDC (considering 6 decimal places)
    //   const tx = await program.methods.
    //     deposit(
    //       new BN(depositAmount), 
    //   ).accountsPartial({
    //       smartWallet: smartWalletPda,
    //       bankSmartWallet: bankSmartWalletPda,
    //       bankSmartWalletTokenAta: bankSmartWalletUsdcAta,
    //       userTokenAta: user1UsdcAta,
    //       user : user1.publicKey,
    //       tokenMint: ALLOWED_TOKENS.usdcMint,
    //       tokenProgram : anchor.utils.token.TOKEN_PROGRAM_ID,
    //       associatedTokenProgram : anchor.utils.token.ASSOCIATED_PROGRAM_ID,
    //       systemProgram: SystemProgram.programId,
    //   }).rpc();
    //   console.log("Deposit transaction signature", tx);
    // });

    // it ("Should deposit native tokens", async function() {
    //   this.timeout(0);

    //   const depositAmount = 1_000_000_000; // 1 SOL
    //   // Wrap SOL to get wSOL
    //   const wrapIx = SystemProgram.transfer({
    //     fromPubkey: user1.publicKey,
    //     toPubkey: user1WsolAta,
    //     lamports: depositAmount,
    //   });
    //   const syncIx = createSyncNativeInstruction(
    //     user1WsolAta,
    //   );
    //   const wrapTx = new Transaction().add(wrapIx, syncIx);
    //   await sendAndConfirmTransaction(
    //     provider.connection,
    //     wrapTx,
    //     [user1.payer],
    //   );
    //   console.log(`Wrapped ${depositAmount / LAMPORTS_PER_SOL} SOL to wSOL for User 1: ${user1.publicKey.toBase58()}`);
      
    //   // deposit wSOL
    //   const tx = await program.methods.
    //     deposit(
    //       new anchor.BN(depositAmount), 
    //   ).accountsPartial({
    //       smartWallet: smartWalletPda,
    //       bankSmartWallet: bankSmartWalletPda,
    //       bankSmartWalletTokenAta: bankSmartWalletWsolAta,
    //       userTokenAta: user1WsolAta,
    //       user : user1.publicKey,
    //       tokenMint: ALLOWED_TOKENS.wsolMint,
    //       tokenProgram : anchor.utils.token.TOKEN_PROGRAM_ID,
    //       associatedTokenProgram : anchor.utils.token.ASSOCIATED_PROGRAM_ID,
    //       systemProgram: SystemProgram.programId,
    //   }).rpc();
    //   console.log("Deposit transaction signature", tx);
    // });

    // execute instruction
    it ("Should execute instruction", async function() {
      this.timeout(0);

      const CONFIG_SEED = "CONFIG";
      const VAULT_SEED = "VAULT";
      const BANK_VAULT_SEED = "BANK_VAULT";

      const TOKENS = {
        usdcMint : new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"), 
        wsolMint : new PublicKey("So11111111111111111111111111111111111111112"),
      };

      //let authority : Wallet;
      let recipient : PublicKey;
      //authority.publicKey = new PublicKey("Fa6Ysa52FzLUYveWA8ZTcVNraYrEqvnwkUkrAjEVo15z")
      //let configPda : PublicKey;
      //let vaultPda : PublicKey;
      //let bankVaultPda : PublicKey;

      //let userUsdcAta : PublicKey;
      //let bankVaultUsdcAta : PublicKey;
      const idl1 = JSON.parse(fs.readFileSync(path.resolve('/Users/mac/Desktop/BunnyWallet/Solana/solana-lending/tests/time_lock_wallet/time_locked_wallet.json'), 'utf-8'));
      const unlockTimestamp = Math.floor(Date.now() / 1000) + 60;
      const amount = new BN(1_000); // 1 USDC 
      const isSol = false;
      let program1 : Program<TimeLockedWallet>;
      program1 = new Program(idl1 as any, provider);
      
      let configPda = PublicKey.findProgramAddressSync(
        [Buffer.from(CONFIG_SEED)],
        program1.programId
      )[0];

      let vaultPda = PublicKey.findProgramAddressSync(
        [Buffer.from(VAULT_SEED), bankSmartWalletPda.toBuffer()],
        program1.programId
      )[0];

      let bankVaultPda = PublicKey.findProgramAddressSync(
        [Buffer.from(BANK_VAULT_SEED), bankSmartWalletPda.toBuffer()],
        program1.programId
      )[0];
      
      let userUsdcAta = (await getOrCreateAssociatedTokenAccount(
        provider.connection,
        authority.payer,
        TOKENS.usdcMint,
        authority.publicKey,
        true,
      )).address;
      //console.log("aaaaaaaa", bankVaultPda);
      let bankVaultUsdcAta = (await getOrCreateAssociatedTokenAccount(
        provider.connection,
        authority.payer,
        TOKENS.usdcMint,
        bankVaultPda,
        true,
      )).address;
    
    //let account : InstructionAccountMeta[];
    
    const ix: TransactionInstruction = await program1.methods.
      initializeLock(
        new BN(unlockTimestamp),
        authority.publicKey,
        amount,
        isSol
    ).accountsPartial({
        vault : vaultPda,
        bankVault : bankVaultPda,
        userTokenAta : bankSmartWalletUsdcAta,
        bankVaultTokenAta : bankVaultUsdcAta,
        user : bankSmartWalletPda,
        tokenMint : TOKENS.usdcMint,
        associatedTokenProgram : anchor.utils.token.ASSOCIATED_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
    })
    .instruction();
    
    // console.log(ix.keys);
    
    // console.log(ix);
    // console.log(bankSmartWalletPda);
    // console.log(bankSmartWalletUsdcAta);
    
    // const ix1 = createTransferInstruction(
    //   bankSmartWalletUsdcAta,
    //   user2UsdcAta,
    //   bankSmartWalletPda,
    //   1,
    // )

    const ix1 = createTransferInstruction(
      user1UsdcAta,
      user2UsdcAta,
      user1.publicKey,
      1,
    )

    const ix2 = await program1.methods.
      withdraw(
    ).accountsPartial({
        vault : vaultPda,
        bankVault : bankVaultPda,
        bankVaultTokenAta : bankVaultUsdcAta,
        recipientTokenAta : user1UsdcAta,
        owner : bankSmartWalletPda,
        tokenMint : TOKENS.usdcMint,
        associatedTokenProgram : anchor.utils.token.ASSOCIATED_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
    }).instruction();
    
    // let remainingAccounts = ix2.keys.map(acc => ({
    //     pubkey: acc.pubkey,
    //     isSigner: acc.isSigner,
    //     isWritable: acc.isWritable,
    //   }));
    //   remainingAccounts.push({
    //     pubkey: ix2.programId,
    //     isSigner: false,
    //     isWritable: false
    //   },)
      //console.log(remainingAccounts);
      
      // remainingAccounts[4].isSigner = false;
      // remainingAccounts[4].isWritable = false;
      // console.log(remainingAccounts);

      // let remainingAccount2 = normalizeRemainingAccounts(ix, bankSmartWalletPda);
      // console.log(remainingAccount2);
    console.log(ix1.keys);
    const tx = new Transaction().add(ix1);

    const sig = await provider.sendAndConfirm(tx)
    console.log("Signature:", sig);
      // const tx = await program.methods.executeInstruction(
      //     ix1.programId,
      //     ix1.keys,
      //     ix1.data
      //   ).accountsPartial({
      //     smartWallet: smartWalletPda,
      //     user: user1.publicKey,
      //   }).remainingAccounts(normalizeRemainingAccounts(ix1, bankSmartWalletPda))
      //   .signers([authority.payer])
      //   .rpc();
      //(await tx).feePayer = bankSmartWalletPda;
      //const sig = await connection.sendRawTransaction(tx.serialize());
      //console.log("Execute Instruction transaction signature", sig);
    }); 
  //   it ("Should execute instruction", async function() {
  //     this.timeout(0);
  //     const transferIx = createTransferInstruction(
  //       bankSmartWalletUsdcAta,
  //       user2UsdcAta,
  //       bankSmartWalletPda,
  //       1_000, // 0.1 USDC (considering 6 decimal places)
  //       // [],
  //       // ALLOWED_TOKENS.usdcMint,
  //     )
  //     console.log(transferIx);

  //     let remainingAccounts = transferIx.keys.map(acc => ({
  //       pubkey: acc.pubkey,
  //       isSigner: acc.isSigner,
  //       isWritable: acc.isWritable,
  //     }));
  //     remainingAccounts.push({
  //       pubkey: TOKEN_PROGRAM_ID,
  //       isSigner: false,
  //       isWritable: false
  //     },)
  //     remainingAccounts[2].isSigner = false;
  //     remainingAccounts[2].isWritable = true;
  //     console.log(remainingAccounts);
      
  //     // console.log(remainingAccounts);

  //       const tx = await program.methods.executeInstruction(
  //         transferIx.programId,
  //         transferIx.keys,
  //         transferIx.data
  //       ).accountsPartial({
  //         smartWallet: smartWalletPda,
  //         user: user1.publicKey,
  //       }).remainingAccounts(remainingAccounts).rpc();
  //       console.log("Execute Instruction transaction signature", tx);
  //     });
  });

  
    // Lending on Jupiter 
    // it ("Should lending on Jupiter", async function() {
    //   this.timeout(0);
    //   // get depositContext from Jupiter Lend
    //   // const depositContext = await getDepositContext({
    //   //   asset : new PublicKey(user1UsdcAta.),
    //   //   signer : user1.publicKey,
    //   //   connection : new Connection(clusterApiUrl('mainnet-beta'), 'confirmed')
    //   // });
    //   // console.log(depositContext);
      
    //   const depositContext = {
    //     mint : new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"),
    //     lendingAdmin : new PublicKey("DeF2BVMjWdCamK71nqBZ7uzQkLeW9MJ6C7zoCKLJXEmW"),
    //     lending : new PublicKey("98Uy7eonumvRbhQvP5Jt7B3WjNqpndioMF99xvR7sDVa"),
    //     fTokenMint : new PublicKey("2Wx1tTo8PkTP95NyKoFNPTtcLnYaSowDkExwbHDKAZQu"),
    //     supplyTokenReservesLiquidity : new PublicKey("644Eh222dNe1V6sSRkYHBcdpxfjtxBBptAJ6mZujRRNo"),
    //     lendingSupplyPositionOnLiquidity : new PublicKey("B5JAZXGKaZfWsUrauprZVNQM7HwXN8AfKVTt25qtDKYV"),
    //     rateModel : new PublicKey("CpSRFppSpkdPw7juvRpSxwVyZMN3y8g7cHXCbrc3MBUs"),
    //     vault : new PublicKey("CWFPa1gcDqGyeTHTmdbhGjCnQv7eRfdhnBpZKFzNr1R2"),
    //     liquidity : new PublicKey("DFHSbFzMU67yHK9yLsLBLso7aEnzrB4ZQR7KBujmSU3M"),
    //     liquidityProgram : new PublicKey("5uDkCoM96pwGYhAUucvCzLfm5UcjVRuxz6gH81RnRBmL"),
    //     rewardsRateModel : new PublicKey("GGtryeuwjcWoG6zg4Xi1vUJN1xRhypms4xt129BKTUxt"),
    //     tokenProgram : new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
    //     associatedTokenProgram : new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"),
    //     systemProgram : new PublicKey("11111111111111111111111111111111"),
    //   }
    //   console.log(depositContext);
    //   let ftokenMint = PublicKey.findProgramAddressSync(
    //     [Buffer.from("F_TOKEN_MINT"), ALLOWED_TOKENS.usdcMint.toBuffer()],
    //     JUPITER_LENDING_PROGRAM
    //   );
    //   console.log(ftokenMint);
    
    //   let bankSmartWalletFtokenAta = (await getOrCreateAssociatedTokenAccount(
    //     provider.connection,
    //     authority.payer,
    //     depositContext.fTokenMint,
    //     bankSmartWalletPda,
    //     true,   
    //   )).address;
    //   try {
    //     const depositAmount = 100_000;
    //     const tx = await program.methods.
    //       userDepositToJupiter(
    //         // new BN(depositAmount),
    //     ).accountsPartial({
    //         smartWallet : smartWalletPda,
    //         bankSmartWallet : bankSmartWalletPda,
    //         bankSmartWalletTokenAta : bankSmartWalletUsdcAta,
    //         bankSmartWalletFtokenAta : bankSmartWalletFtokenAta,
    //         allowedToken : allowedTokenPda,
    //         positionInfo : positionInfoPda,
    //         lendingAdmin : depositContext.lendingAdmin,
    //         lending : depositContext.lending,
    //         supplyTokenReservesLiquidity : depositContext.supplyTokenReservesLiquidity,
    //         lendingSupplyPositionOnLiquidity : depositContext.lendingSupplyPositionOnLiquidity,
    //         rateModel : depositContext.rateModel,
    //         vault : depositContext.vault,
    //         liquidity : depositContext.liquidity,
    //         liquidityProgram : depositContext.liquidityProgram,
    //         rewardsRateModel : depositContext.rewardsRateModel,
    //         jupiterLendingProgram : JUPITER_LENDING_PROGRAM,
    //         user : user1.publicKey,
    //         ftokenMint : depositContext.fTokenMint,
    //         tokenMint : ALLOWED_TOKENS.usdcMint,
    //         tokenProgram : depositContext.tokenProgram,
    //         associatedTokenProgram : depositContext.associatedTokenProgram,
    //         systemProgram: depositContext.systemProgram,
    //     }).rpc();

    //     console.log("Depisot JupiterLend transaction signature", tx);
    //     const positionInfo = await program.account.positionInfo.fetch(positionInfoPda);
    //     console.log("Config:", positionInfo.totalDeposited.toString());
    //   } catch (err) {
    //     const logs = err.logs ?? err.error?.logs;
    //     console.log("🧾 Error logs:", logs);
    //     throw err;
    //   }
    // });

    // withdraw from JupiterLend
    // it ("Should lending on Jupiter", async function() {
    //   this.timeout(0);
    //   const withdrawContext = {
    //     mint : new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"),
    //     lendingAdmin : new PublicKey("DeF2BVMjWdCamK71nqBZ7uzQkLeW9MJ6C7zoCKLJXEmW"),
    //     lending : new PublicKey("98Uy7eonumvRbhQvP5Jt7B3WjNqpndioMF99xvR7sDVa"),
    //     fTokenMint : new PublicKey("2Wx1tTo8PkTP95NyKoFNPTtcLnYaSowDkExwbHDKAZQu"),
    //     supplyTokenReservesLiquidity : new PublicKey("644Eh222dNe1V6sSRkYHBcdpxfjtxBBptAJ6mZujRRNo"),
    //     lendingSupplyPositionOnLiquidity : new PublicKey("B5JAZXGKaZfWsUrauprZVNQM7HwXN8AfKVTt25qtDKYV"),
    //     rateModel : new PublicKey("CpSRFppSpkdPw7juvRpSxwVyZMN3y8g7cHXCbrc3MBUs"),
    //     vault : new PublicKey("CWFPa1gcDqGyeTHTmdbhGjCnQv7eRfdhnBpZKFzNr1R2"),
    //     claimAccount : new PublicKey("dUnUR9XxaVWZo5FUi5DGqsMWfAzYPdtgkuiDbPLLtYX"), ////
    //     liquidity : new PublicKey("DFHSbFzMU67yHK9yLsLBLso7aEnzrB4ZQR7KBujmSU3M"),
    //     liquidityProgram : new PublicKey("5uDkCoM96pwGYhAUucvCzLfm5UcjVRuxz6gH81RnRBmL"),
    //     rewardsRateModel : new PublicKey("GGtryeuwjcWoG6zg4Xi1vUJN1xRhypms4xt129BKTUxt"),
    //     tokenProgram : new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
    //     associatedTokenProgram : new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"),
    //     systemProgram : new PublicKey("11111111111111111111111111111111"),
    //   }

    //   let bankSmartWalletFtokenAta = (await getOrCreateAssociatedTokenAccount(
    //     provider.connection,
    //     authority.payer,
    //     withdrawContext.fTokenMint,
    //     bankSmartWalletPda,
    //     true,   
    //   )).address;
    //   try {
    //     const withdrawAmount = 80_000;
    //     const tx = await program.methods.
    //       userWithdrawFromJupiter(
    //         new BN(withdrawAmount),
    //     ).accountsPartial({
    //         config : configPda,
    //         smartWallet : smartWalletPda,
    //         bankSmartWallet : bankSmartWalletPda,
    //         bankSmartWalletTokenAta : bankSmartWalletUsdcAta,
    //         bankSmartWalletFtokenAta : bankSmartWalletFtokenAta,
    //         feeWallet : JUPITER_FEE_WALLET,
    //         feeWalletTokenAta : feeWalletUsdcAta,
    //         allowedToken : allowedTokenPda,
    //         positionInfo : positionInfoPda,
    //         lendingAdmin : withdrawContext.lendingAdmin,
    //         lending : withdrawContext.lending,
    //         supplyTokenReservesLiquidity : withdrawContext.supplyTokenReservesLiquidity,
    //         lendingSupplyPositionOnLiquidity : withdrawContext.lendingSupplyPositionOnLiquidity,
    //         rateModel : withdrawContext.rateModel,
    //         vault : withdrawContext.vault,
    //         claimAccount : withdrawContext.claimAccount,
    //         liquidity : withdrawContext.liquidity,
    //         liquidityProgram : withdrawContext.liquidityProgram,
    //         rewardsRateModel : withdrawContext.rewardsRateModel,
    //         jupiterLendingProgram : JUPITER_LENDING_PROGRAM,
    //         user : user1.publicKey,
    //         ftokenMint : withdrawContext.fTokenMint,
    //         tokenMint : ALLOWED_TOKENS.usdcMint,
    //         tokenProgram : withdrawContext.tokenProgram,
    //         associatedTokenProgram : withdrawContext.associatedTokenProgram,
    //         systemProgram: withdrawContext.systemProgram,
    //     }).rpc();
    //     console.log("Withdraw JupiterLend transaction signature", tx);
    //   } catch (err) {
    //     const logs = err.logs ?? err.error?.logs;
    //     console.log("🧾 Error logs:", logs);
    //     throw err;
    //   }
    // });

    // withdraw from JupiterLend
    // it ("Should lending on Jupiter", async function() {
    //   this.timeout(0);
    //   const JupiterWithdrawFeeContext = {
    //     mint : new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"),
    //     lendingAdmin : new PublicKey("DeF2BVMjWdCamK71nqBZ7uzQkLeW9MJ6C7zoCKLJXEmW"),
    //     lending : new PublicKey("98Uy7eonumvRbhQvP5Jt7B3WjNqpndioMF99xvR7sDVa"),
    //     fTokenMint : new PublicKey("2Wx1tTo8PkTP95NyKoFNPTtcLnYaSowDkExwbHDKAZQu"),
    //     supplyTokenReservesLiquidity : new PublicKey("644Eh222dNe1V6sSRkYHBcdpxfjtxBBptAJ6mZujRRNo"),
    //     lendingSupplyPositionOnLiquidity : new PublicKey("B5JAZXGKaZfWsUrauprZVNQM7HwXN8AfKVTt25qtDKYV"),
    //     rateModel : new PublicKey("CpSRFppSpkdPw7juvRpSxwVyZMN3y8g7cHXCbrc3MBUs"),
    //     vault : new PublicKey("CWFPa1gcDqGyeTHTmdbhGjCnQv7eRfdhnBpZKFzNr1R2"),
    //     claimAccount : new PublicKey("dUnUR9XxaVWZo5FUi5DGqsMWfAzYPdtgkuiDbPLLtYX"), ////
    //     liquidity : new PublicKey("DFHSbFzMU67yHK9yLsLBLso7aEnzrB4ZQR7KBujmSU3M"),
    //     liquidityProgram : new PublicKey("5uDkCoM96pwGYhAUucvCzLfm5UcjVRuxz6gH81RnRBmL"),
    //     rewardsRateModel : new PublicKey("GGtryeuwjcWoG6zg4Xi1vUJN1xRhypms4xt129BKTUxt"),
    //     tokenProgram : new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
    //     associatedTokenProgram : new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"),
    //     systemProgram : new PublicKey("11111111111111111111111111111111"),
    //   }

    //   let bankSmartWalletFtokenAta = (await getOrCreateAssociatedTokenAccount(
    //     provider.connection,
    //     authority.payer,
    //     JupiterWithdrawFeeContext.fTokenMint,
    //     bankSmartWalletPda,
    //     true,   
    //   )).address;

    //   try {
    //     const tx = await program.methods.
    //       jupiterWithdrawFee(
    //     ).accountsPartial({
    //         config : configPda,
    //         smartWallet : smartWalletPda,
    //         bankSmartWallet : bankSmartWalletPda,
    //         bankSmartWalletTokenAta : bankSmartWalletUsdcAta,
    //         bankSmartWalletFtokenAta : bankSmartWalletFtokenAta,
    //         feeWallet : JUPITER_FEE_WALLET,
    //         feeWalletTokenAta : feeWalletUsdcAta,
    //         allowedToken : allowedTokenPda,
    //         positionInfo : positionInfoPda,
    //         lendingAdmin : JupiterWithdrawFeeContext.lendingAdmin,
    //         lending : JupiterWithdrawFeeContext.lending,
    //         supplyTokenReservesLiquidity : JupiterWithdrawFeeContext.supplyTokenReservesLiquidity,
    //         lendingSupplyPositionOnLiquidity : JupiterWithdrawFeeContext.lendingSupplyPositionOnLiquidity,
    //         rateModel : JupiterWithdrawFeeContext.rateModel,
    //         vault : JupiterWithdrawFeeContext.vault,
    //         claimAccount : JupiterWithdrawFeeContext.claimAccount,
    //         liquidity : JupiterWithdrawFeeContext.liquidity,
    //         liquidityProgram : JupiterWithdrawFeeContext.liquidityProgram,
    //         rewardsRateModel : JupiterWithdrawFeeContext.rewardsRateModel,
    //         jupiterLendingProgram : JUPITER_LENDING_PROGRAM,
    //         authority : user1.publicKey,
    //         user : user1.publicKey,
    //         ftokenMint : JupiterWithdrawFeeContext.fTokenMint,
    //         tokenMint : ALLOWED_TOKENS.usdcMint,
    //         tokenProgram : JupiterWithdrawFeeContext.tokenProgram,
    //         associatedTokenProgram : JupiterWithdrawFeeContext.associatedTokenProgram,
    //         systemProgram: JupiterWithdrawFeeContext.systemProgram,
    //     }).rpc();
    //     console.log("Withdraw JupiterLend transaction signature", tx);
    //   } catch (err) {
    //     const logs = err.logs ?? err.error?.logs;
    //     console.log("🧾 Error logs:", logs);
    //     throw err;
    //   }          
    // });



    //const test = program.account.
    // it ("Should lending on Jupiter", async function() {
    //   this.timeout(0);
    //     const provider = anchor.AnchorProvider.env();
    //     anchor.setProvider(provider);
    //   let wsol = new PublicKey("So11111111111111111111111111111111111111112");
    //   let usdc = new PublicKey("QHYKt1B7bBJsohxS4TV9Tfs3sjXYYbYmipRA2QVJRJY");
    //    // get depositContext from Jupiter Lend
    //   const depositContext = await getDepositContext({
    //     asset : usdc,
    //     signer : new PublicKey("AA21BSr7LZAdkyv7UF4EuMDnNEeczjmaDQWBa1rcVxH9"),
    //     connection : new Connection(clusterApiUrl('mainnet-beta'), 'confirmed')
    //   });
    //   // console.log(depositContext);
    //     // Gọi IDL
    //     const idl = JSON.parse(fs.readFileSync('/Users/mac/Desktop/BunnyWallet/Solana/solana-lending/tests/idl/jupiter/jupiter-lend.json', 'utf-8'));

    //     // Dùng IDL chứa metadata programId (nếu có)
    //     let program : Program<Lending>;
    //     program = new Program(idl as any, provider)

    //     // Gọi account:
    //     const data = await program.account.lending.fetch(new PublicKey("2vVYHYM8VYnvZqQWpTJSj8o8DBf1wM8pVs3bsTgYZiqJ"))
    //     console.log(data.tokenExchangePrice.toNumber())
    //     // console.log(data.liquidityExchangePrice.toNumber());
    //     // console.log(data)
    //     // const amount = await provider.connection.getAccountInfo(new PublicKey("GxhQbsNhUYuPs1jWJ7TB5PZtpaiPNx5E4dW4mnkEUWBR"))
    //     // console.log(AccountLayout.decode(amount.data).amount);  
    //});
      
    // // Solend

    ////////////
  //});
});

