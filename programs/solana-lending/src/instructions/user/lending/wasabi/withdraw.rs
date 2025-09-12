use anchor_lang::{
    prelude::*, 
    solana_program::{instruction::Instruction, program::invoke_signed}, 
    system_program
};
use anchor_spl::{
    associated_token::AssociatedToken, token::Token, token_2022::Token2022, token_interface::{Mint, TokenAccount}
};
use crate::{
    constants::{ALLOWED_TOKEN_SEED, BANK_SMART_WALLET_SEED, CONFIG_SEED, FEE_CONFIG_SEED, POSITION_INFO_SEED, SMART_WALLET_SEED, WASABI_LENDING_PROGRAM, WASABI_LEND_SEED}, 
    errors::SolanaLendingError, 
    instructions::JupiterFeeConfig, 
    states::{AllowedToken, Config, PositionInfo, SmartWallet}, 
    utils::token_transfer_with_signer
};

#[derive(Accounts)]
pub struct UserWithdrawFromWasabi<'info> {  
    #[account(
        seeds = [CONFIG_SEED],
        bump
    )]
    pub config: Box<Account<'info, Config>>,

    #[account(
        seeds = [SMART_WALLET_SEED, user.key().as_ref()],
        bump
    )]
    pub smart_wallet: Box<Account<'info, SmartWallet>>,

    ///CHECK:
    #[account(
        mut,
        seeds = [BANK_SMART_WALLET_SEED, user.key().as_ref()],
        bump,
        owner = system_program::ID,
    )]
    pub bank_smart_wallet: UncheckedAccount<'info>,

    #[account(
        mut,
        associated_token::mint = token_mint,
        associated_token::authority = bank_smart_wallet,
    )]
    pub bank_smart_wallet_token_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        associated_token::mint = stoken_mint,
        associated_token::authority = bank_smart_wallet,
    )]
    pub bank_smart_wallet_stoken_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
       seeds = [WASABI_LEND_SEED, FEE_CONFIG_SEED],
        bump
    )]
    pub fee_config: Account<'info, JupiterFeeConfig>, 

    ///CHECK:
    #[account(address = config.fee_wallet)]
    pub fee_wallet: AccountInfo<'info>,

    #[account(
        mut,
        associated_token::mint = token_mint,
        associated_token::authority = fee_wallet,
    )]
    pub fee_wallet_token_ata: Box<InterfaceAccount<'info, TokenAccount>>,

     ///CHECK:
    #[account(
        seeds = [ALLOWED_TOKEN_SEED, token_mint.key().as_ref()],
        bump,
    )]
    pub allowed_token : AccountInfo<'info>,

    #[account(
        mut,
        seeds = [POSITION_INFO_SEED, user.key().as_ref(), token_mint.key().as_ref()],
        bump
    )]
    pub position_info: Box<Account<'info, PositionInfo>>,

    ///CHECK:
    #[account(mut)]
    pub lp_vault: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub vault: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub global_settings: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub event_authority : AccountInfo<'info>,
    // Target lending program
    ///CHECK:
    pub wasabi_lending_program: UncheckedAccount<'info>,

    #[account(mut)]
    pub user: Signer<'info>,
    #[account(mut)]
    pub stoken_mint: InterfaceAccount<'info, Mint>,
    pub token_mint: InterfaceAccount<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub token2022_program: Program<'info, Token2022>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

fn get_withdraw_discriminator() -> Vec<u8> {
    // discriminator = sha256("global:withdraw")[0..8]
    vec![183, 18, 70, 156, 148, 109, 161, 34]
}

pub fn withdraw(
    ctx : Context<UserWithdrawFromWasabi>, 
) -> Result<()> {
    let fee_config = &ctx.accounts.fee_config;
    let smart_wallet = &ctx.accounts.smart_wallet;  
    let user = &ctx.accounts.user;
    let bank_smart_wallet = &ctx.accounts.bank_smart_wallet;
    let wasabi_lending_program = &ctx.accounts.wasabi_lending_program;
    let allowed_token = &ctx.accounts.allowed_token;
    let position_info = &mut ctx.accounts.position_info;

    // get token balance before withdraw token from Wasabi
    let token_balance_before = ctx.accounts.bank_smart_wallet_token_ata.amount;
    let stoken_balance_before = ctx.accounts.bank_smart_wallet_stoken_ata.amount;

    let allowed_token_data = AllowedToken::try_deserialize(
        &mut &allowed_token.data.borrow()[..]
    )?;

    if allowed_token_data.is_locked {
        return Err(SolanaLendingError::TokenAlreadyLocked.into());
    }

    if wasabi_lending_program.key() != WASABI_LENDING_PROGRAM {
        return Err(SolanaLendingError::InvalidProgram.into());
    }

    // withdraw 
    let mut instruction_data : Vec<u8> = get_withdraw_discriminator();
    instruction_data.extend_from_slice(&stoken_balance_before.to_le_bytes());

    let account_metas = vec![
        // singer
        AccountMeta::new(ctx.accounts.bank_smart_wallet.key(), true),
        AccountMeta::new(ctx.accounts.bank_smart_wallet_token_ata.key(), false),
        AccountMeta::new(ctx.accounts.bank_smart_wallet_stoken_ata.key(), false),
        AccountMeta::new(ctx.accounts.lp_vault.key(), false),
        AccountMeta::new(ctx.accounts.vault.key(), false),
        AccountMeta::new_readonly(ctx.accounts.token_mint.key(), false),
        AccountMeta::new(ctx.accounts.stoken_mint.key(), false),
        AccountMeta::new_readonly(ctx.accounts.global_settings.key(), false),
        AccountMeta::new_readonly(ctx.accounts.token_program.key(), false),
        AccountMeta::new_readonly(ctx.accounts.token2022_program.key(), true),
        AccountMeta::new_readonly(ctx.accounts.event_authority.key(), false),
        AccountMeta::new_readonly(ctx.accounts.wasabi_lending_program.key(), false),
    ];

    let instruction = Instruction {
        program_id : wasabi_lending_program.key(),
        accounts : account_metas,
        data : instruction_data,
    };

    let authority = ctx.accounts.user.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        BANK_SMART_WALLET_SEED,
        authority.as_ref(),
        &[ctx.accounts.smart_wallet.bump],
    ]];

    invoke_signed(
        &instruction, 
        &[
            bank_smart_wallet.to_account_info(),
            ctx.accounts.bank_smart_wallet_token_ata.to_account_info(),
            ctx.accounts.bank_smart_wallet_stoken_ata.to_account_info(),
            ctx.accounts.lp_vault.to_account_info(),
            ctx.accounts.vault.to_account_info(),
            ctx.accounts.token_mint.to_account_info(),
            ctx.accounts.stoken_mint.to_account_info(),
            ctx.accounts.global_settings.to_account_info(),
            ctx.accounts.token_program.to_account_info(),
            ctx.accounts.token2022_program.to_account_info(),
            ctx.accounts.event_authority.to_account_info(),
            ctx.accounts.wasabi_lending_program.to_account_info(),
        ], 
        signer_seeds
    ).map_err(|_| SolanaLendingError::CpiToWasabiLendingProgramFailed)?;
    
    // get token balance after withdraw token from Save
    ctx.accounts.bank_smart_wallet_token_ata.reload()
        .map_err(|_|SolanaLendingError::FailedToGetBalance)?;
    let token_balance_after = &ctx.accounts.bank_smart_wallet_token_ata.amount;
    let received_amount = token_balance_after.checked_sub(token_balance_before)
        .ok_or(SolanaLendingError::Overflow)?;

    // calculate profit 
    let profit = if received_amount < position_info.total_deposited {
        0
    } else {
        received_amount
            .checked_sub(position_info.total_deposited)
            .ok_or(SolanaLendingError::Overflow)?
    };

    let performance_fee = if smart_wallet.agent != user.key() {
        fee_config.pro_earn_performance_fee_percent
    } else {
        fee_config.simple_earn_performance_fee_percent
    };
    // calculate and transfer performance fee
    if performance_fee != 0 {
        let performance_fee = profit
        .checked_mul(performance_fee.into())
        .and_then(|v| v.checked_div(100))
        .ok_or(SolanaLendingError::Overflow)?;

        position_info.performance_fee_paid  
        .checked_add(performance_fee)
        .ok_or(SolanaLendingError::Overflow)?;
        // transfer performance fee
        token_transfer_with_signer(
            ctx.accounts.bank_smart_wallet_token_ata.to_account_info(), 
            bank_smart_wallet.to_account_info(), 
            ctx.accounts.fee_wallet_token_ata.to_account_info(), 
            &ctx.accounts.token_program, 
            signer_seeds, 
            performance_fee
        ).map_err(|_|SolanaLendingError::CpiToSaveLendingProgramFailed)?;
    }

    position_info.protocol = Pubkey::default();
    position_info.total_deposited = 0;
    Ok(())
    
}