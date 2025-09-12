// import { web3, AnchorProvider, setProvider } from "@project-serum/anchor";
import { Program, AnchorProvider } from "@coral-xyz/anchor";
import { PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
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
    createAssociatedTokenAccountInstruction,
    createSyncNativeInstruction,
    createCloseAccountInstruction,
} from "@solana/spl-token";
import { config } from "process";

const solanaLendingIdl = JSON.parse(fs.readFileSync(path.resolve('./sdk/protocol/solana_lending/solana_lending.json'), 'utf-8'));

const PROGRAM_ID = {
    solanaLending: new PublicKey("6nrq3sSQsjTyJuqbGTfwUhKAtbJPwqrboj1H9BJCzVYT"),
    jupiterLend : new PublicKey("7tjE28izRUjzmxC1QNXnNwcc4N82CNYCexf3k8mw67s3"),
    saveLend : new PublicKey("ALend7Ketfx5bxh6ghsCDXAoDrhvEmsXT3cynB6aPLgx"),
}

const CONFIG_SEED = "CONFIG";
const POSITION_INFO_SEED = "POSITION_INFO";
const SMART_WALLET_SEED = "SMART_WALLET";
const BANK_SMART_WALLET_SEED = "BANK_SMART_WALLET";
const ALLOWED_TOKEN_SEED = "ALLOWED_TOKEN";
const FEE_CONFIG_SEED = "FEE_CONFIG";

const feeWallet = new PublicKey("Fa6Ysa52FzLUYveWA8ZTcVNraYrEqvnwkUkrAjEVo15z");
const ALLOWED_TOKENS = {
    usdcMint : new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"), 
    wsolMint : new PublicKey("So11111111111111111111111111111111111111112"),
};
const CTOKENS = {   
    csolMint : new PublicKey("FzwZWRMc3GCqjSrcpVX3ueJc6UpcV6iWWb7ZMsTXE3Gf"),
}
//Jupiter
const JUPITER_LEND_SEED = "JUPITER_LEND";
//Save
const SAVE_LEND_SEED = "SAVE_LEND";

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

    allowedTokenPda : (tokenMint : PublicKey) => 
        PublicKey.findProgramAddressSync(
        [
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

export const JUPITER_LEND_ACCOUNTS = {
  mint: () => new PublicKey("4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"),
  ftokenMint: () => new PublicKey(""),
  lendingAdmin: () => new PublicKey("DeF2BVMjWdCamK71nqBZ7uzQkLeW9MJ6C7zoCKLJXEmW"),
  lending: () => new PublicKey("98Uy7eonumvRbhQvP5Jt7B3WjNqpndioMF99xvR7sDVa"),
  fTokenMint: () => new PublicKey("2Wx1tTo8PkTP95NyKoFNPTtcLnYaSowDkExwbHDKAZQu"),
  supplyTokenReservesLiquidity: () => new PublicKey("644Eh222dNe1V6sSRkYHBcdpxfjtxBBptAJ6mZujRRNo"),
  lendingSupplyPositionOnLiquidity: () => new PublicKey("B5JAZXGKaZfWsUrauprZVNQM7HwXN8AfKVTt25qtDKYV"),
  rateModel: () => new PublicKey("CpSRFppSpkdPw7juvRpSxwVyZMN3y8g7cHXCbrc3MBUs"),
  vault: () => new PublicKey("CWFPa1gcDqGyeTHTmdbhGjCnQv7eRfdhnBpZKFzNr1R2"),
  claimAccount: () => new PublicKey("dUnUR9XxaVWZo5FUi5DGqsMWfAzYPdtgkuiDbPLLtYX"),
  liquidity: () => new PublicKey("DFHSbFzMU67yHK9yLsLBLso7aEnzrB4ZQR7KBujmSU3M"),
  liquidityProgram: () => new PublicKey("5uDkCoM96pwGYhAUucvCzLfm5UcjVRuxz6gH81RnRBmL"),
  rewardsRateModel: () => new PublicKey("GGtryeuwjcWoG6zg4Xi1vUJN1xRhypms4xt129BKTUxt"),
  tokenProgram: () => new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
  associatedTokenProgram: () => new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"),
  systemProgram: () => new PublicKey("11111111111111111111111111111111"),
};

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
        allowedToken: (tokenMint : PublicKey) => solanaLendingProgram.account.allowedToken.fetch(SOLANA_LENDING_ACCOUNTS.allowedTokenPda(tokenMint)),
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

        addAllowedToken: (
            tokenMint : PublicKey,
        ) => solanaLendingProgram.methods.addAllowedToken(
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            allowedToken : SOLANA_LENDING_ACCOUNTS.allowedTokenPda(tokenMint),
            authority : provider.publicKey,
            tokenMint : tokenMint,
            systemProgram : SystemProgram.programId,
        }),

        lockAllowedToken: (
            tokenMint : PublicKey,
            isLock : boolean
        ) => solanaLendingProgram.methods.lockAllowedToken(
            isLock
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            allowedToken : SOLANA_LENDING_ACCOUNTS.allowedTokenPda(tokenMint),
            authority : provider.publicKey,
            tokenMint : tokenMint,
            tokenProgram : TOKEN_PROGRAM_ID,
        }),

        updateJupiterFeeConfig: (
            simpleEarnPerformanceFeePercent : BN,
            proEarnPerformanceFeePercent : BN,
            managementFee : BN,
        ) => solanaLendingProgram.methods.updateJupiterFeeConfig(
            simpleEarnPerformanceFeePercent,
            proEarnPerformanceFeePercent,
            managementFee,
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            feeConfig : SOLANA_LENDING_ACCOUNTS.JupiterFeeConfigPda
        }),

        updateSaveFeeConfig: (
            simpleEarnPerformanceFeePercent : BN,
            proEarnPerformanceFeePercent : BN,
            managementFee : BN,
        ) => solanaLendingProgram.methods.updateSaveFeeConfig(
            simpleEarnPerformanceFeePercent,
            proEarnPerformanceFeePercent,
            managementFee,
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            feeConfig : SOLANA_LENDING_ACCOUNTS.SaveFeeConfigPda
        }),

        jupiterWithdrawFee: (
            user : PublicKey,
            tokenMint : PublicKey,
            tokenIsToken2022 : boolean,
            ftokenMint : PublicKey,
            ftokenIsToken2022 : boolean,
        ) => solanaLendingProgram.methods.jupiterWithdrawFee(
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(user),
            bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(user),
            bankSmartWalletTokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(user, tokenMint, tokenIsToken2022),
            bankSmartWalletFtokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(user, ftokenMint, ftokenIsToken2022),
            feeConfig : SOLANA_LENDING_ACCOUNTS.JupiterFeeConfigPda,
            feeWallet : feeWallet,
            feeWalletTokenAta : SOLANA_LENDING_ACCOUNTS.feeWalletTokenAta(feeWallet, tokenMint, tokenIsToken2022),
            allowedToken : SOLANA_LENDING_ACCOUNTS.allowedTokenPda(tokenMint),
            positionInfo : SOLANA_LENDING_ACCOUNTS.positionInfoPda(user, tokenMint),
            lendingAdmin : JUPITER_LEND_ACCOUNTS.lendingAdmin(),
            lending : JUPITER_LEND_ACCOUNTS.lending(),
            supplyTokenReservesLiquidity : JUPITER_LEND_ACCOUNTS.supplyTokenReservesLiquidity(),
            lendingSupplyPositionOnLiquidity : JUPITER_LEND_ACCOUNTS.lendingSupplyPositionOnLiquidity(),
            rateModel : JUPITER_LEND_ACCOUNTS.rateModel(),
            vault : JUPITER_LEND_ACCOUNTS.vault(),
            claimAccount : JUPITER_LEND_ACCOUNTS.claimAccount(),
            liquidity : JUPITER_LEND_ACCOUNTS.liquidity(),
            liquidityProgram : JUPITER_LEND_ACCOUNTS.liquidityProgram(),
            rewardsRateModel : JUPITER_LEND_ACCOUNTS.rewardsRateModel(),
            jupiterLendingProgram : PROGRAM_ID.jupiterLend,
            authority : provider.publicKey,
            user : user,
            ftokenMint : ftokenMint,
            tokenMint : tokenMint,
            tokenProgram : JUPITER_LEND_ACCOUNTS.tokenProgram(),
            associatedTokenProgram : JUPITER_LEND_ACCOUNTS.associatedTokenProgram(),
            systemProgram : JUPITER_LEND_ACCOUNTS.systemProgram(),
        }),

        //user 
        initSmartWallet: (
        ) => solanaLendingProgram.methods.initSmartWallet(
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
            user : provider.publicKey,
            systemProgram : SystemProgram.programId,
        }),

        switchAgent: (
        ) => solanaLendingProgram.methods.switchAgent(
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            user : provider.publicKey,
            systemProgram : SystemProgram.programId,
        }),

        depositToSamartWallet: (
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
            ix : TransactionInstruction,
        ) => solanaLendingProgram.methods.executeInstruction(
            ix.programId,
            ix.keys,
            ix.data
        ).accountsPartial({
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            user : provider.publicKey,
        }).remainingAccounts(normalizeRemainingAccounts(ix, SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey))),

        userDepositToJupiter: (
            tokenMint : PublicKey,
        ) => solanaLendingProgram.methods.userDepositToJupiter(
        ).accountsPartial({
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
            bankSmartWalletTokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, tokenMint, false),
            bankSmartWalletFtokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, JUPITER_LEND_ACCOUNTS.fTokenMint(), false),
            allowedToken : SOLANA_LENDING_ACCOUNTS.allowedTokenPda(tokenMint),
            positionInfo : SOLANA_LENDING_ACCOUNTS.positionInfoPda(provider.publicKey, tokenMint),
            lendingAdmin : JUPITER_LEND_ACCOUNTS.lendingAdmin(),
            lending : JUPITER_LEND_ACCOUNTS.lending(),
            supplyTokenReservesLiquidity : JUPITER_LEND_ACCOUNTS.supplyTokenReservesLiquidity(),
            lendingSupplyPositionOnLiquidity : JUPITER_LEND_ACCOUNTS.lendingSupplyPositionOnLiquidity(),
            rateModel : JUPITER_LEND_ACCOUNTS.rateModel(),
            vault : JUPITER_LEND_ACCOUNTS.vault(),
            liquidity : JUPITER_LEND_ACCOUNTS.liquidity(),
            liquidityProgram : JUPITER_LEND_ACCOUNTS.liquidityProgram(),
            rewardsRateModel : JUPITER_LEND_ACCOUNTS.rewardsRateModel(),
            jupiterLendingProgram : PROGRAM_ID.jupiterLend,
            user : provider.publicKey,
            ftokenMint : JUPITER_LEND_ACCOUNTS.fTokenMint(),
            tokenMint : tokenMint,
            tokenProgram : JUPITER_LEND_ACCOUNTS.tokenProgram(),
            associatedTokenProgram : JUPITER_LEND_ACCOUNTS.associatedTokenProgram(),
            systemProgram : JUPITER_LEND_ACCOUNTS.systemProgram(),
        }),

        userWithdrawFromJupiter: (
            tokenMint : PublicKey,
        ) => solanaLendingProgram.methods.userWithdrawFromJupiter(
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
            bankSmartWalletTokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, tokenMint, false),
            bankSmartWalletFtokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, JUPITER_LEND_ACCOUNTS.fTokenMint(), false),
            feeConfig : SOLANA_LENDING_ACCOUNTS.JupiterFeeConfigPda,
            feeWallet : feeWallet,
            feeWalletTokenAta : SOLANA_LENDING_ACCOUNTS.feeWalletTokenAta(feeWallet, tokenMint, false),
            allowedToken : SOLANA_LENDING_ACCOUNTS.allowedTokenPda(tokenMint),
            positionInfo : SOLANA_LENDING_ACCOUNTS.positionInfoPda(provider.publicKey, tokenMint),
            lendingAdmin : JUPITER_LEND_ACCOUNTS.lendingAdmin(),
            lending : JUPITER_LEND_ACCOUNTS.lending(),
            supplyTokenReservesLiquidity : JUPITER_LEND_ACCOUNTS.supplyTokenReservesLiquidity(),
            lendingSupplyPositionOnLiquidity : JUPITER_LEND_ACCOUNTS.lendingSupplyPositionOnLiquidity(),
            rateModel : JUPITER_LEND_ACCOUNTS.rateModel(),
            vault : JUPITER_LEND_ACCOUNTS.vault(),
            claimAccount : JUPITER_LEND_ACCOUNTS.claimAccount(),
            liquidity : JUPITER_LEND_ACCOUNTS.liquidity(),
            liquidityProgram : JUPITER_LEND_ACCOUNTS.liquidityProgram(),
            rewardsRateModel : JUPITER_LEND_ACCOUNTS.rewardsRateModel(),
            jupiterLendingProgram : PROGRAM_ID.jupiterLend,
            user : provider.publicKey,
            ftokenMint : JUPITER_LEND_ACCOUNTS.fTokenMint(),
            tokenMint : tokenMint,
            tokenProgram : JUPITER_LEND_ACCOUNTS.tokenProgram(),
            associatedTokenProgram : JUPITER_LEND_ACCOUNTS.associatedTokenProgram(),
            systemProgram : JUPITER_LEND_ACCOUNTS.systemProgram(),
        }),

        userDepositToSave: (
            tokenMint : PublicKey,
        ) => solanaLendingProgram.methods.userDepositToSave(
        ).accountsPartial({
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
            bankSmartWalletTokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, tokenMint, false),
            bankSmartWalletCtokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, CTOKENS.csolMint, false),
            allowedToken : SOLANA_LENDING_ACCOUNTS.allowedTokenPda(tokenMint),
            positionInfo : SOLANA_LENDING_ACCOUNTS.positionInfoPda(provider.publicKey, tokenMint),
            reserveAccount : new PublicKey("5VVLD7BQp8y3bTgyF5ezm1ResyMTR3PhYsT4iHFU8Sxz"),
            saveVaultTokenAta : new PublicKey("furd3XUtjXZ2gRvSsoUts9A5m8cMJNqdsyR2Rt8vY9s"),
            lendingMarketAccount : new PublicKey("GvjoVKNjBvQcFaSKUW1gTE7DxhSpjHbE69umVR5nPuQp"),
            derivedLendingMarketAuthority : new PublicKey("EhJ4fwaXUp7aiwvZThSUaGWCaBQAJe3AEaJJJVCn3UCK"),
            saveLendingProgram : PROGRAM_ID.saveLend,
            user : provider.publicKey,
            ctokenMint : CTOKENS.csolMint,
            tokenMint : ALLOWED_TOKENS.wsolMint,
            tokenProgram : TOKEN_PROGRAM_ID,
            associatedTokenProgram : ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
        }),

        userWithdrawFromSave: (
            tokenMint : PublicKey,
        ) => solanaLendingProgram.methods.userWithdrawFromSave(
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
            bankSmartWalletTokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, tokenMint, false),
            bankSmartWalletCtokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, CTOKENS.csolMint, false),
            feeConfig : SOLANA_LENDING_ACCOUNTS.SaveFeeConfigPda,
            feeWallet : feeWallet,
            feeWalletTokenAta : SOLANA_LENDING_ACCOUNTS.feeWalletTokenAta(feeWallet, tokenMint, false),
            allowedToken : SOLANA_LENDING_ACCOUNTS.allowedTokenPda(tokenMint),
            positionInfo : SOLANA_LENDING_ACCOUNTS.positionInfoPda(provider.publicKey, tokenMint),
            reserveAccount : new PublicKey("5VVLD7BQp8y3bTgyF5ezm1ResyMTR3PhYsT4iHFU8Sxz"),
            saveLendingProgram : PROGRAM_ID.saveLend,
            saveVaultTokenAta : new PublicKey("furd3XUtjXZ2gRvSsoUts9A5m8cMJNqdsyR2Rt8vY9s"),
            lendingMarketAccount : new PublicKey("GvjoVKNjBvQcFaSKUW1gTE7DxhSpjHbE69umVR5nPuQp"),
            derivedLendingMarketAuthority : new PublicKey("EhJ4fwaXUp7aiwvZThSUaGWCaBQAJe3AEaJJJVCn3UCK"),
            user : provider.publicKey,
            ctokenMint : CTOKENS.csolMint,
            tokenMint : ALLOWED_TOKENS.wsolMint,
            tokenProgram : TOKEN_PROGRAM_ID,
            associatedTokenProgram : ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
        }),

        //bot 
        botDepositToJupiter: (
            user : PublicKey,
            tokenMint : PublicKey,
        ) => solanaLendingProgram.methods.botDepositToJupiter(
        ).accountsPartial({
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(user),
            bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(user),
            bankSmartWalletTokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(user, tokenMint, false),
            bankSmartWalletFtokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(user, JUPITER_LEND_ACCOUNTS.fTokenMint(), false),
            allowedToken : SOLANA_LENDING_ACCOUNTS.allowedTokenPda(tokenMint),
            positionInfo : SOLANA_LENDING_ACCOUNTS.positionInfoPda(user, tokenMint),
            lendingAdmin : JUPITER_LEND_ACCOUNTS.lendingAdmin(),
            lending : JUPITER_LEND_ACCOUNTS.lending(),
            supplyTokenReservesLiquidity : JUPITER_LEND_ACCOUNTS.supplyTokenReservesLiquidity(),
            lendingSupplyPositionOnLiquidity : JUPITER_LEND_ACCOUNTS.lendingSupplyPositionOnLiquidity(),
            rateModel : JUPITER_LEND_ACCOUNTS.rateModel(),
            vault : JUPITER_LEND_ACCOUNTS.vault(),
            liquidity : JUPITER_LEND_ACCOUNTS.liquidity(),
            liquidityProgram : JUPITER_LEND_ACCOUNTS.liquidityProgram(),
            rewardsRateModel : JUPITER_LEND_ACCOUNTS.rewardsRateModel(),
            jupiterLendingProgram : PROGRAM_ID.jupiterLend,
            bot : provider.publicKey,
            user : user,
            ftokenMint : JUPITER_LEND_ACCOUNTS.fTokenMint(),
            tokenMint : tokenMint,
            tokenProgram : JUPITER_LEND_ACCOUNTS.tokenProgram(),
            associatedTokenProgram : JUPITER_LEND_ACCOUNTS.associatedTokenProgram(),
            systemProgram : JUPITER_LEND_ACCOUNTS.systemProgram(),
        }),

        botWithdrawFromJupiter: (
            user : PublicKey,
            tokenMint : PublicKey,
        ) => solanaLendingProgram.methods.botWithdrawFromJupiter(
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(user),
            bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(user),
            bankSmartWalletTokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(user, tokenMint, false),
            bankSmartWalletFtokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(user, JUPITER_LEND_ACCOUNTS.fTokenMint(), false),
            feeConfig : SOLANA_LENDING_ACCOUNTS.JupiterFeeConfigPda,
            feeWallet : feeWallet,
            feeWalletTokenAta : SOLANA_LENDING_ACCOUNTS.feeWalletTokenAta(feeWallet, tokenMint, false),
            allowedToken : SOLANA_LENDING_ACCOUNTS.allowedTokenPda(tokenMint),
            positionInfo : SOLANA_LENDING_ACCOUNTS.positionInfoPda(user, tokenMint),
            lendingAdmin : JUPITER_LEND_ACCOUNTS.lendingAdmin(),
            lending : JUPITER_LEND_ACCOUNTS.lending(),
            supplyTokenReservesLiquidity : JUPITER_LEND_ACCOUNTS.supplyTokenReservesLiquidity(),
            lendingSupplyPositionOnLiquidity : JUPITER_LEND_ACCOUNTS.lendingSupplyPositionOnLiquidity(),
            rateModel : JUPITER_LEND_ACCOUNTS.rateModel(),
            vault : JUPITER_LEND_ACCOUNTS.vault(),
            claimAccount : JUPITER_LEND_ACCOUNTS.claimAccount(),
            liquidity : JUPITER_LEND_ACCOUNTS.liquidity(),
            liquidityProgram : JUPITER_LEND_ACCOUNTS.liquidityProgram(),
            rewardsRateModel : JUPITER_LEND_ACCOUNTS.rewardsRateModel(),
            jupiterLendingProgram : PROGRAM_ID.jupiterLend,
            bot : provider.publicKey,
            user : user,
            ftokenMint : JUPITER_LEND_ACCOUNTS.fTokenMint(),
            tokenMint : tokenMint,
            tokenProgram : JUPITER_LEND_ACCOUNTS.tokenProgram(),
            associatedTokenProgram : JUPITER_LEND_ACCOUNTS.associatedTokenProgram(),
            systemProgram : JUPITER_LEND_ACCOUNTS.systemProgram(),
        }),

        botDepositToSave: (
            user : PublicKey,
            tokenMint : PublicKey,
        ) => solanaLendingProgram.methods.botDepositToSave(
        ).accountsPartial({
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
            bankSmartWalletTokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, tokenMint, false),
            bankSmartWalletCtokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, CTOKENS.csolMint, false),
            allowedToken : SOLANA_LENDING_ACCOUNTS.allowedTokenPda(tokenMint),
            positionInfo : SOLANA_LENDING_ACCOUNTS.positionInfoPda(provider.publicKey, tokenMint),
            reserveAccount : new PublicKey("5VVLD7BQp8y3bTgyF5ezm1ResyMTR3PhYsT4iHFU8Sxz"),
            saveVaultTokenAta : new PublicKey("furd3XUtjXZ2gRvSsoUts9A5m8cMJNqdsyR2Rt8vY9s"),
            lendingMarketAccount : new PublicKey("GvjoVKNjBvQcFaSKUW1gTE7DxhSpjHbE69umVR5nPuQp"),
            derivedLendingMarketAuthority : new PublicKey("EhJ4fwaXUp7aiwvZThSUaGWCaBQAJe3AEaJJJVCn3UCK"),
            saveLendingProgram : PROGRAM_ID.saveLend,
            bot : provider.publicKey,
            user : user,
            ctokenMint : CTOKENS.csolMint,
            tokenMint : ALLOWED_TOKENS.wsolMint,
            tokenProgram : TOKEN_PROGRAM_ID,
            associatedTokenProgram : ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
        }),

        botWithdrawFromSave: (
            user : PublicKey,
            tokenMint : PublicKey,
        ) => solanaLendingProgram.methods.botWithdrawFromSave(
        ).accountsPartial({
            config : SOLANA_LENDING_ACCOUNTS.configPda,
            smartWallet : SOLANA_LENDING_ACCOUNTS.smartWalletPda(provider.publicKey),
            bankSmartWallet : SOLANA_LENDING_ACCOUNTS.bankSmartWalletPda(provider.publicKey),
            bankSmartWalletTokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, tokenMint, false),
            bankSmartWalletCtokenAta : SOLANA_LENDING_ACCOUNTS.bankSmartWalletAta(provider.publicKey, CTOKENS.csolMint, false),
            feeConfig : SOLANA_LENDING_ACCOUNTS.SaveFeeConfigPda,
            feeWallet : feeWallet,
            feeWalletTokenAta : SOLANA_LENDING_ACCOUNTS.feeWalletTokenAta(feeWallet, tokenMint, false),
            allowedToken : SOLANA_LENDING_ACCOUNTS.allowedTokenPda(tokenMint),
            positionInfo : SOLANA_LENDING_ACCOUNTS.positionInfoPda(provider.publicKey, tokenMint),
            reserveAccount : new PublicKey("5VVLD7BQp8y3bTgyF5ezm1ResyMTR3PhYsT4iHFU8Sxz"),
            saveLendingProgram : PROGRAM_ID.saveLend,
            saveVaultTokenAta : new PublicKey("furd3XUtjXZ2gRvSsoUts9A5m8cMJNqdsyR2Rt8vY9s"),
            lendingMarketAccount : new PublicKey("GvjoVKNjBvQcFaSKUW1gTE7DxhSpjHbE69umVR5nPuQp"),
            derivedLendingMarketAuthority : new PublicKey("EhJ4fwaXUp7aiwvZThSUaGWCaBQAJe3AEaJJJVCn3UCK"),
            bot : provider.publicKey,
            user : user,
            ctokenMint : CTOKENS.csolMint,
            tokenMint : ALLOWED_TOKENS.wsolMint,
            tokenProgram : TOKEN_PROGRAM_ID,
            associatedTokenProgram : ASSOCIATED_TOKEN_PROGRAM_ID,
            systemProgram: SystemProgram.programId,
        }),     
    }
}