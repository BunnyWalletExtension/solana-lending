import * as anchor from "@coral-xyz/anchor";
import { Program, Wallet } from "@coral-xyz/anchor";
import { SolanaLending } from '../target/types/solana_lending';
import idl from '../target/idl/solana_lending.json';
import {
  PublicKey,
  Keypair,
  SystemProgram,
  LAMPORTS_PER_SOL,
  Transaction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  createMint,
  mintTo,
  getAccount,
  getOrCreateAssociatedTokenAccount,
  createSyncNativeInstruction,
} from "@solana/spl-token";
import { assert, expect } from "chai";

describe('Solana Lending', function() {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);    

  const program : Program<SolanaLending> = new Program(idl as any, provider)

  let authority : Wallet;
  let feeWallet : Wallet;
  let botServer : Wallet;  
  let user1 : Wallet;

  let smartWalletUsdcAta : PublicKey;
  let smartWalletWsolAta : PublicKey;
  let user1UsdcAta : PublicKey;
  let user1WsolAta : PublicKey;

  let configPda : PublicKey;
  let positionInfoPda : PublicKey;
  let smartWalletPda : PublicKey;
  let allowedTokenPda : PublicKey;

  const CONFIG_SEED = "CONFIG";
  const POSITION_INFO_SEED = "POSITION_INFO";
  const SMART_WALLET_SEED = "SMART_WALLET";
  const ALLOWED_TOKEN_SEED = "ALLOWED_TOKEN";

  const PERFORMANCE_FEE_PERCENT = 1000; //10%
  const ALLOWED_TOKENS = {
    usdcMint : new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"), 
    wsolMint : new PublicKey("So11111111111111111111111111111111111111112"),
  };

  before(async function() {
    this.timeout(0);
    authority = provider.wallet as any;
    feeWallet = provider.wallet as any; 
    botServer = provider.wallet as any;

    user1 = provider.wallet as any;

    [configPda] = PublicKey.findProgramAddressSync(
      [Buffer.from(CONFIG_SEED)],
      program.programId
    );

    [positionInfoPda] = PublicKey.findProgramAddressSync(
      [Buffer.from(POSITION_INFO_SEED), authority.publicKey.toBuffer()],
      program.programId
    );

    [smartWalletPda] = PublicKey.findProgramAddressSync(
      [Buffer.from(SMART_WALLET_SEED), authority.publicKey.toBuffer()],
      program.programId
    );

    [allowedTokenPda] = PublicKey.findProgramAddressSync(
      [Buffer.from(ALLOWED_TOKEN_SEED), ALLOWED_TOKENS.usdcMint.toBuffer()],
      program.programId
    );

    smartWalletUsdcAta = (await getOrCreateAssociatedTokenAccount(
      provider.connection,
      authority.payer,
      ALLOWED_TOKENS.usdcMint,
      smartWalletPda,
      true,
    )).address;

    smartWalletWsolAta = (await getOrCreateAssociatedTokenAccount(
      provider.connection,
      authority.payer,
      ALLOWED_TOKENS.wsolMint,
      smartWalletPda,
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
  });

  // Protocol Functions
  describe("Protocol Functions", function () {
    // init 
    // it("Should initialize the contract", async function () {
    //   this.timeout(0);

    //   const tx = await program.methods.
    //     initialize(
    //       botServer.publicKey,
    //       feeWallet.publicKey,
    //       new anchor.BN(PERFORMANCE_FEE_PERCENT),
    //   ).accountsPartial({
    //       config: configPda,
    //       authority: authority.publicKey,
    //       systemProgram: SystemProgram.programId,
    //   }).rpc();

    //   console.log("Initialization transaction signature", tx);
    //   const config = await program.account.config.fetch(configPda);
    //   console.log("Config:", config);
    // });

    // configure
    // it("Should configure the contract", async function () {
    //   this.timeout(0);
      
    //   const NEW_PERFORMANCE_FEE_PERCENT = 2000; //20%
    //   const field: any = {
    //     botServer : botServer,
    //     feeWallet: feeWallet.publicKey,
    //     performanceFeePercent: new anchor.BN(NEW_PERFORMANCE_FEE_PERCENT),
    //   };
    //   const tx = await program.methods.
    //     configure(field).accountsPartial({
    //       config: configPda,
    //       authority: authority.publicKey,
    //   }).rpc();

    //   console.log("Configuration transaction signature", tx);
    //   const config = await program.account.config.fetch(configPda);
    //   console.log("Config:", config);
    //   assert.ok(config.performanceFeePercent.toNumber() === NEW_PERFORMANCE_FEE_PERCENT);
    // });

    // add allowed token
    // it("Should add allowed token", async function () {
    //   this.timeout(0);
 
    //   const tx = await program.methods.
    //     addAllowedToken(
    //   ).accountsPartial({
    //     config: configPda,
    //     allowedToken: allowedTokenPda,
    //     authority: authority.publicKey,
    //     tokenMint : ALLOWED_TOKENS.usdcMint,
    //     systemProgram: SystemProgram.programId,
    //   }).rpc();   
    //   console.log("Add Allowed Token transaction signature", tx);
    //   const allowedToken = await program.account.allowedToken.fetch(allowedTokenPda);
    //   console.log("Allowed Token:", allowedToken);
    //   assert.ok(allowedToken.tokenMint.equals(ALLOWED_TOKENS.usdcMint));
    // });

    // lock allowed token
  //   it("Should lock allowed token", async function () {
  //     this.timeout(0);

  //     const tx = await program.methods.
  //       lockAllowedToken(
  //       true,
  //     ).accountsPartial({
  //       config: configPda,
  //       allowedToken: allowedTokenPda,
  //       authority: authority.publicKey,
  //       tokenMint : ALLOWED_TOKENS.usdcMint,
  //       tokenProgram : anchor.utils.token.TOKEN_PROGRAM_ID,
  //     }).rpc();   
  //     console.log("Lock Allowed Token transaction signature", tx);
  //     const allowedToken = await program.account.allowedToken.fetch(allowedTokenPda);
  //     console.log("Allowed Token:", allowedToken);
  //     assert.ok(allowedToken.isLocked === true);
  //   });
  });
  // User Functions
  describe("User Functions", function () {

    // init smart wallet
    // it("Should initialize smart wallet", async function () {
    //   this.timeout(0);

    //   const tx = await program.methods.
    //     initSmartWallet(
    //   ).accountsPartial({
    //       config: configPda,
    //       smartWallet: smartWalletPda,
    //       user : user1.publicKey,
    //       systemProgram: SystemProgram.programId,
    //   }).rpc();
    //   console.log("Init Smart Wallet transaction signature", tx);
    //   const smartWallet = await program.account.smartWallet.fetch(smartWalletPda);
    //   console.log("Smart Wallet:", smartWallet);
    //   assert.ok(smartWallet.authority.equals(user1.publicKey));
    // });

    // deposit tokens 
    it ("Should deposit tokens", async function() {
      this.timeout(0);

      const depositAmount = 100000; // 0.1 USDC (considering 6 decimal places)
      const tx = await program.methods.
        deposit(
          new anchor.BN(depositAmount), 
      ).accountsPartial({
          smartWallet: smartWalletPda,
          smartWalletTokenAta: smartWalletWsolAta,
          userTokenAta: user1WsolAta,
          user : user1.publicKey,
          tokenMint: ALLOWED_TOKENS.wsolMint,
          tokenProgram : anchor.utils.token.TOKEN_PROGRAM_ID,
          associatedTokenProgram : anchor.utils.token.ASSOCIATED_PROGRAM_ID,
          systemProgram: SystemProgram.programId,
      }).rpc();
      console.log("Deposit transaction signature", tx);
    });

  });
});

