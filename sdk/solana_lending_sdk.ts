// import { web3, AnchorProvider, setProvider } from "@project-serum/anchor";
import { Program, AnchorProvider } from "@coral-xyz/anchor";
import { PublicKey, SystemProgram, TransactionInstruction, VersionedMessage } from "@solana/web3.js";
import type { SolanaLending } from "./protocol/solana_lending/solana_lending.ts";
import fs from 'fs';
import path from 'path';
import BN from "bn.js";
import type { AccountMeta } from "@solana/web3.js";
import {
    ASSOCIATED_TOKEN_PROGRAM_ID,
    TOKEN_PROGRAM_ID,
    TOKEN_2022_PROGRAM_ID,
    getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { getDepositContext, getWithdrawContext } from "@jup-ag/lend/earn";
import { SYSTEM_PROGRAM_ID } from "@coral-xyz/anchor/dist/cjs/native/system.js";

const solanaLendingIdl = JSON.parse(fs.readFileSync(path.resolve('./sdk/protocol/solana_lending/solana_lending.json'), 'utf-8'));

const PROGRAM_ID = {
    solanaLending: new PublicKey("2SA95A2LaKELTXoBTgsLc3cEcQ2ugfVwnTVhZmX7t4vL"),
    jupiterLend : new PublicKey("jup3YeL8QhtSx1e253b2FDvsMNC87fDrgQZivbrndc9"),
    saveLend : new PublicKey("So1endDq2YkqhipRh3WViPa8hdiSpxWy6z3Z6tMCpAo"),
    wasabiLend : new PublicKey("spicyTHtbmarmUxwFSHYpA8G4uP2nRNq38RReMpoZ9c"),
}

const CONFIG_SEED = "CONFIG";
const POSITION_INFO_SEED = "POSITION_INFO";
const SMART_WALLET_SEED = "SMART_WALLET";
const BANK_SMART_WALLET_SEED = "BANK_SMART_WALLET";
const ALLOWED_TOKEN_SEED = "ALLOWED_TOKEN";
const FEE_CONFIG_SEED = "FEE_CONFIG";

const feeWallet = new PublicKey("Fa6Ysa52FzLUYveWA8ZTcVNraYrEqvnwkUkrAjEVo15z");
const feeTokenMint = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");

//Jupiter
const JUPITER_LEND_SEED = "JUPITER_LEND";
//Save
const SAVE_LEND_SEED = "SAVE_LEND";
//Wasabi
const WASABI_LEND_SEED = "WASABI_LEND";
export const SOLANA_LENDING_ACCOUNTS = {
    configPda : PublicKey.findProgramAddressSync(
      [Buffer.from(CONFIG_SEED)],
      PROGRAM_ID.solanaLending
    )[0],

    positionInfoPda : (user : PublicKey, tokenMint : PublicKey) => 
        PublicKey.findProgramAddressSync(
        [
            Buffer.from(POSITION_INFO_SEED), 
            user.toBuffer(), 
            tokenMint.toBuffer()
        ],
        PROGRAM_ID.solanaLending
    )[0],

    smartWalletPda : (user : PublicKey) => 
        PublicKey.findProgramAddressSync(
        [
            Buffer.from(SMART_WALLET_SEED), 
            user.toBuffer()
        ],
        PROGRAM_ID.solanaLending
    )[0],

    bankSmartWalletPda : (user : PublicKey) => 
        PublicKey.findProgramAddressSync(
        [
            Buffer.from(BANK_SMART_WALLET_SEED), 
            user.toBuffer()
        ],
        PROGRAM_ID.solanaLending
    )[0],

    jupiterAllowedTokenPda : (tokenMint : PublicKey) => 
        PublicKey.findProgramAddressSync(
        [
            Buffer.from(JUPITER_LEND_SEED), 
            Buffer.from(ALLOWED_TOKEN_SEED), 
            tokenMint.toBuffer()
        ],
        PROGRAM_ID.solanaLending
    )[0],

    saveAllowedTokenPda : (tokenMint : PublicKey) => 
        PublicKey.findProgramAddressSync(
        [
            Buffer.from(SAVE_LEND_SEED), 
            Buffer.from(ALLOWED_TOKEN_SEED), 
            tokenMint.toBuffer()
        ],
        PROGRAM_ID.solanaLending
    )[0],

    wasabiAllowedTokenPda : (tokenMint : PublicKey) => 
        PublicKey.findProgramAddressSync(
        [
            Buffer.from(WASABI_LEND_SEED), 
            Buffer.from(ALLOWED_TOKEN_SEED), 
            tokenMint.toBuffer()
        ],
        PROGRAM_ID.solanaLending
    )[0],

    JupiterFeeConfigPda : PublicKey.findProgramAddressSync(
        [
            Buffer.from(JUPITER_LEND_SEED),
            Buffer.from(FEE_CONFIG_SEED),
        ],
        PROGRAM_ID.solanaLending
    )[0],

    SaveFeeConfigPda : PublicKey.findProgramAddressSync(
        [
            Buffer.from(SAVE_LEND_SEED),
            Buffer.from(FEE_CONFIG_SEED),
        ],
        PROGRAM_ID.solanaLending
    )[0],
    
    feeWalletTokenAta : (feeWallet : PublicKey, tokenMint : PublicKey, isToken2022: boolean) => {
        if (isToken2022) {
            return getAssociatedTokenAddressSync(tokenMint, feeWallet, false, TOKEN_2022_PROGRAM_ID)
        } 
        return getAssociatedTokenAddressSync(tokenMint, feeWallet, false)
    },

    userAta : (user : PublicKey, tokenMint : PublicKey, isToken2022: boolean) => {
        if (isToken2022) {
            return getAssociatedTokenAddressSync(tokenMint, user, false, TOKEN_2022_PROGRAM_ID)
        } 
        return getAssociatedTokenAddressSync(tokenMint, user, false)
    },

    bankSmartWalletAta: (user : PublicKey, tokenMint : PublicKey, isToken2022: boolean) => {
        let bankSmartWallet = SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(user);
        if (isToken2022) {
            return getAssociatedTokenAddressSync(tokenMint, bankSmartWallet, true, TOKEN_2022_PROGRAM_ID)
        } 
        return getAssociatedTokenAddressSync(tokenMint, bankSmartWallet, true)
    },
    
}

export function getSaveAccount(
  tokenMint: PublicKey,
) {
  const LIST: Record<string, { reserveAccount: PublicKey; ctokenMint: PublicKey, vaultTokenAta: PublicKey, vaultcTokenAta: PublicKey}> = {
    // SOL
    "So11111111111111111111111111111111111111112": {
      reserveAccount: new PublicKey("8PbodeaosQP19SjYFx855UMqWxH2HynZLdBXmsrbac36"),
      ctokenMint: new PublicKey("5h6ssFpeDeRbzsEHDbTQNH7nVGgsKrZydxdSTnLm6QdV"),
      vaultTokenAta : new PublicKey("8UviNr47S8eL6J3WfDxMRa3hvLta1VDJwNWqsDgtN3Cv"),
      vaultcTokenAta : new PublicKey("B1ATuYXNkacjjJS78MAmqu8Lu8PvEPt51u4oBasH1m1g")
    },
    // USDC
    "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v": {
      reserveAccount: new PublicKey("BgxfHJDzm44T7XG68MYKx7YisTjZu73tVovyZSjJMpmw"),
      ctokenMint: new PublicKey("993dVFL2uXWYeoXuEBFXR4BijeXdTv4s6BzsCjJZuwqk"),
      vaultTokenAta : new PublicKey("8SheGtsopRUDzdiD6v6BR9a6bqZ9QwywYQY99Fp5meNf"),
      vaultcTokenAta : new PublicKey("UtRy8gcEu9fCkDuUrU8EmC7Uc6FZy5NCwttzG7i6nkw")
    },
    // USDT
    "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB": {
      reserveAccount: new PublicKey("8K9WC8xoh2rtQNY7iEGXtPvfbDCi563SdWhCAhuMP2xE"),
      ctokenMint: new PublicKey("BTsbZDV7aCMRJ3VNy9ygV4Q2UeEo9GpR8D6VvmMZzNr8"),
      vaultTokenAta : new PublicKey("3CdpSW5dxM7RTxBgxeyt8nnnjqoDbZe48tsBs9QUrmuN"),
      vaultcTokenAta : new PublicKey("CXDxj6cepVv9nWh4QYqWS2MpeoVKBLKJkMfo3c6Y1Lud")
    },
  };

  const entry = LIST[tokenMint.toBase58()];
  if (!entry) return null;

  const { reserveAccount, ctokenMint, vaultTokenAta, vaultcTokenAta } = entry;

  const lendingMarketAccount = new PublicKey("4UpD2fh7xH3VP9QQaXtsS1YY3bxzWhtfpks7FatyKvdY");
  const derivedLendingMarketAuthority = new PublicKey("DdZR6zRFiUt4S5mg7AV1uKB2z1f1WzcNYCaTEEWPAuby");
//   const vaultTokenAta = getAssociatedTokenAddressSync(tokenMint, derivedLendingMarketAuthority, true);
//   const vaultcTokenAta = getAssociatedTokenAddressSync(ctokenMint, derivedLendingMarketAuthority, true);

  return {
    lendingMarketAccount,
    derivedLendingMarketAuthority,
    reserveAccount,
    ctokenMint,
    vaultTokenAta,
    vaultcTokenAta
  };
}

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

export const SOLANA_LENDING_PROGRAM = (provider : AnchorProvider) => {
    let solanaLendingProgram: Program<SolanaLending> = new Program(solanaLendingIdl as any, provider)
    return {
        // QUERY 
        config: () => solanaLendingProgram.account.config.fetch(SOLANA_LENDING_ACCOUNTS.configPda),
        //allowedToken: (tokenMint : PublicKey) => solanaLendingProgram.account.allowedToken.fetch(SOLANA_LENDING_ACCOUNTS.allowedTokenPda(tokenMint)),
        positionInfo : (user : PublicKey) => solanaLendingProgram.account.positionInfo.fetch(SOLANA_LENDING_ACCOUNTS.smartWalletPda(user)),
        smartWallet: (user : PublicKey) => solanaLendingProgram.account.smartWallet.fetch(SOLANA_LENDING_ACCOUNTS.smartWalletPda(user)),

        // EXECUTE
        // admin
        configure: (
            field : any
        ) => solanaLendingProgram.methods.configure(
            field
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            authority: provider.publicKey,
        }),

        addJupiterAllowedToken: (
            tokenMint : PublicKey,
        ) => solanaLendingProgram.methods.addJupiterAllowedToken(
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            allowedToken : SOLANA_LENDING_ACCOUNTS.jupiterAllowedTokenPda(tokenMint),
            authority : provider.publicKey,
            tokenMint : tokenMint,
            systemProgram : SystemProgram.programId,
        }),

        lockJupiterAllowedToken: (
            tokenMint : PublicKey,
            isLock : boolean
        ) => solanaLendingProgram.methods.lockJupiterAllowedToken(
            isLock
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            allowedToken : SOLANA_LENDING_ACCOUNTS.jupiterAllowedTokenPda(tokenMint),
            authority : provider.publicKey,
            tokenMint : tokenMint,
            tokenProgram : TOKEN_PROGRAM_ID,
        }),

        addSaveAllowedToken: (
            tokenMint : PublicKey,
        ) => solanaLendingProgram.methods.addSaveAllowedToken(
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            allowedToken : SOLANA_LENDING_ACCOUNTS.saveAllowedTokenPda(tokenMint),
            authority : provider.publicKey,
            tokenMint : tokenMint,
            systemProgram : SystemProgram.programId,
        }),

        lockSupiterAllowedToken: (
            tokenMint : PublicKey,
            isLock : boolean
        ) => solanaLendingProgram.methods.lockSaveAllowedToken(
            isLock
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            allowedToken : SOLANA_LENDING_ACCOUNTS.saveAllowedTokenPda(tokenMint),
            authority : provider.publicKey,
            tokenMint : tokenMint,
            tokenProgram : TOKEN_PROGRAM_ID,
        }),

        updateJupiterFeeConfig: (
            simpleEarnPerformanceFeePercent : BN,
            proEarnPerformanceFeePercent : BN,
        ) => solanaLendingProgram.methods.updateJupiterFeeConfig(
            simpleEarnPerformanceFeePercent,
            proEarnPerformanceFeePercent,
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            feeConfig : SOLANA_LENDING_ACCOUNTS.JupiterFeeConfigPda
        }),

        updateSaveFeeConfig: (
            simpleEarnPerformanceFeePercent : BN,
            proEarnPerformanceFeePercent : BN,
        ) => solanaLendingProgram.methods.updateSaveFeeConfig(
            simpleEarnPerformanceFeePercent,
            proEarnPerformanceFeePercent,
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            feeConfig : SOLANA_LENDING_ACCOUNTS.SaveFeeConfigPda
        }),

        //user 
        initSmartWallet: (
        ) => solanaLendingProgram.methods.initSmartWallet(
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
            feeWallet : feeWallet,
            feeWalletTokenAta : SOLANA_LENDING_ACCOUNTS.feeWalletTokenAta(feeWallet, feeTokenMint, false),
            userTokenAta : SOLANA_LENDING_ACCOUNTS.userAta(provider.publicKey, feeTokenMint, false),
            user : provider.publicKey,
            tokenMint : feeTokenMint,
            systemProgram : SystemProgram.programId,
        }),

        requestSwitchAgent: (
        ) => solanaLendingProgram.methods.requestSwitchAgent(
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            user : provider.publicKey,
            systemProgram : SystemProgram.programId,
        }),

        depositToSmartWallet: (
            tokenMint : PublicKey,
        ) => solanaLendingProgram.methods.depositToSmartWallet(
        ).accountsPartial({
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
            user : provider.publicKey, 
            tokenMint : tokenMint,
            tokenProgram : TOKEN_PROGRAM_ID,
            associatedTokenProgram : ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
        }),

        executeInstruction: (
            ix : TransactionInstruction
        ) => solanaLendingProgram.methods.executeInstruction(
            ix.programId,
            ix.keys,
            ix.data
        ).accountsPartial({
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            user : provider.publicKey,
        }).remainingAccounts(normalizeRemainingAccounts(ix, SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey))),

        depositToJupiter: async (
            user: PublicKey,
            tokenMint: PublicKey,
            deposit_amount: BN
        ) => {
            const depositIx = await getDepositContext({
                asset: tokenMint,
                signer: user,
                connection: provider.connection,
            });
            
            return solanaLendingProgram.methods.depositToJupiter(
                deposit_amount
            ).accountsPartial({
                smartWallet: SOLANA_LENDING_ACCOUNTS.smartWalletPda(user),
                bankSmartWallet: SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(user),
                bankSmartWalletTokenAta: SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(user, tokenMint, false),
                bankSmartWalletFtokenAta: SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(user, depositIx.fTokenMint, false),
                allowedToken: SOLANA_LENDING_ACCOUNTS.jupiterAllowedTokenPda(tokenMint),
                positionInfo: SOLANA_LENDING_ACCOUNTS.positionInfoPda(user, tokenMint),
                lendingAdmin: depositIx.lendingAdmin,
                lending: depositIx.lending,
                supplyTokenReservesLiquidity: depositIx.supplyTokenReservesLiquidity,
                lendingSupplyPositionOnLiquidity: depositIx.lendingSupplyPositionOnLiquidity,
                rateModel: depositIx.rateModel,
                vault: depositIx.vault,
                liquidity: depositIx.liquidity,
                liquidityProgram: depositIx.liquidityProgram,
                rewardsRateModel: depositIx.rewardsRateModel,
                jupiterLendingProgram: PROGRAM_ID.jupiterLend,
                user,
                agent: provider.publicKey,
                ftokenMint: depositIx.fTokenMint,
                tokenMint,
                tokenProgram: TOKEN_PROGRAM_ID,
                associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
                systemProgram: SYSTEM_PROGRAM_ID
            })
        },


        withdrawFromJupiter: async(
            user : PublicKey,
            tokenMint : PublicKey,
            withdraw_amount : BN
        ) => {
            const withdrawContext = await getWithdrawContext({
                asset: tokenMint,
                signer: user,
                connection: provider.connection,
            });
            //console.log(withdrawContext);
            
            return solanaLendingProgram.methods.withdrawFromJupiter(
                withdraw_amount
            ).accountsPartial({
                config : SOLANA_LENDING_ACCOUNTS.configPda,
                smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(user),
                bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(user),
                bankSmartWalletTokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(user, tokenMint, false),
                bankSmartWalletFtokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(user, withdrawContext.fTokenMint, false),
                feeConfig : SOLANA_LENDING_ACCOUNTS.JupiterFeeConfigPda,
                feeWallet : feeWallet,
                feeWalletTokenAta : SOLANA_LENDING_ACCOUNTS.feeWalletTokenAta(feeWallet, tokenMint, false),
                allowedToken : SOLANA_LENDING_ACCOUNTS.jupiterAllowedTokenPda(tokenMint),
                positionInfo : SOLANA_LENDING_ACCOUNTS.positionInfoPda(user, tokenMint),
                lendingAdmin : withdrawContext.lendingAdmin,
                lending : withdrawContext.lending,
                supplyTokenReservesLiquidity : withdrawContext.supplyTokenReservesLiquidity,
                lendingSupplyPositionOnLiquidity : withdrawContext.lendingSupplyPositionOnLiquidity,
                rateModel : withdrawContext.rateModel,
                vault : withdrawContext.vault,
                claimAccount : withdrawContext.claimAccount,
                liquidity : withdrawContext.liquidity,
                liquidityProgram : withdrawContext.liquidityProgram,
                rewardsRateModel : withdrawContext.rewardsRateModel,
                jupiterLendingProgram : PROGRAM_ID.jupiterLend,
                user : user,
                agent : provider.publicKey,
                ftokenMint : withdrawContext.fTokenMint,
                tokenMint : tokenMint,
                tokenProgram : TOKEN_PROGRAM_ID,
                associatedTokenProgram : ASSOCIATED_TOKEN_PROGRAM_ID,
                systemProgram : SYSTEM_PROGRAM_ID,
            })
        },

        depositToSave: (
            user : PublicKey,
            tokenMint : PublicKey,
            deposit_amount : BN
        ) => {
            const saveLendAccount = getSaveAccount(tokenMint);
            return solanaLendingProgram.methods.depositToSave(
                deposit_amount,
            ).accountsPartial({
                smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(user),
                bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(user),
                bankSmartWalletTokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(user, tokenMint, false),
                bankSmartWalletCtokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(user, saveLendAccount.ctokenMint, false),
                allowedToken : SOLANA_LENDING_ACCOUNTS.saveAllowedTokenPda(tokenMint),
                positionInfo : SOLANA_LENDING_ACCOUNTS.positionInfoPda(user, tokenMint),
                reserveAccount : saveLendAccount.reserveAccount,
                saveVaultTokenAta : saveLendAccount.vaultTokenAta,
                lendingMarketAccount : saveLendAccount.lendingMarketAccount,
                derivedLendingMarketAuthority : saveLendAccount.derivedLendingMarketAuthority,
                saveLendingProgram : PROGRAM_ID.saveLend,
                user : user,
                agent : provider.publicKey,
                ctokenMint : saveLendAccount.ctokenMint,
                tokenMint : tokenMint,
                tokenProgram : TOKEN_PROGRAM_ID,
                associatedTokenProgram : ASSOCIATED_TOKEN_PROGRAM_ID,
                systemProgram: SystemProgram.programId,
            })
        },
        withdrawFromSave: (
            user : PublicKey,
            tokenMint : PublicKey,
            withdraw_amount : BN
        ) => { 
            const saveLendAccount = getSaveAccount(tokenMint);
            return solanaLendingProgram.methods.withdrawFromSave(
                withdraw_amount
            ).accountsPartial({
                config : SOLANA_LENDING_ACCOUNTS.configPda,
                smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
                bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
                bankSmartWalletTokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, tokenMint, false),
                bankSmartWalletCtokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, saveLendAccount.ctokenMint, false),
                feeConfig : SOLANA_LENDING_ACCOUNTS.SaveFeeConfigPda,
                feeWallet : feeWallet,
                feeWalletTokenAta : SOLANA_LENDING_ACCOUNTS.feeWalletTokenAta(feeWallet, tokenMint, false),
                allowedToken : SOLANA_LENDING_ACCOUNTS.saveAllowedTokenPda(tokenMint),
                positionInfo : SOLANA_LENDING_ACCOUNTS.positionInfoPda(provider.publicKey, tokenMint),
                reserveAccount : saveLendAccount.reserveAccount,
                saveLendingProgram : PROGRAM_ID.saveLend,
                saveVaultTokenAta : saveLendAccount.vaultTokenAta,
                lendingMarketAccount : saveLendAccount.lendingMarketAccount,
                derivedLendingMarketAuthority : saveLendAccount.derivedLendingMarketAuthority,
                user : user,
                agent : provider.publicKey,
                ctokenMint : saveLendAccount.ctokenMint,
                tokenMint : tokenMint,
                tokenProgram : TOKEN_PROGRAM_ID,
                associatedTokenProgram : ASSOCIATED_TOKEN_PROGRAM_ID,
                systemProgram: SystemProgram.programId,
            })
        },
        // bot 
        switchAgent: (
            user : PublicKey,
        ) => solanaLendingProgram.methods.switchAgent(
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            user : user,
            bot : provider.publicKey,
            systemProgram : SystemProgram.programId,
        }),
    }
}