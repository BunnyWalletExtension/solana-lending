use anchor_lang::{prelude::*, system_program};
use anchor_spl::{
    associated_token::AssociatedToken, 
    token::Token, 
    token_interface::{Mint, TokenAccount}
};

use crate::{
    constants::{BANK_SMART_WALLET_SEED, SMART_WALLET_SEED},
    states::SmartWallet,
    utils::token_transfer_user,
};

#[derive(Accounts)]
pub struct DepositToSmartWallet<'info> {
    #[account(
        seeds = [SMART_WALLET_SEED, user.key().as_ref()],
        bump
    )]
    pub smart_wallet: Box<Account<'info, SmartWallet>>,

    ///CHECK:
    #[account(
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
        associated_token::mint = token_mint,
        associated_token::authority = user,
    )]
    pub user_token_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    // System accounts
    #[account(mut)]
    pub user: Signer<'info>,
    pub token_mint: InterfaceAccount<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn deposit_to_smart_wallet(
    ctx: Context<DepositToSmartWallet>,
) -> Result<()> {
    
    let deposit_amount = ctx.accounts.user_token_ata.amount;
    token_transfer_user(
        ctx.accounts.user_token_ata.to_account_info(),
        &ctx.accounts.user,
        ctx.accounts.bank_smart_wallet_token_ata.to_account_info(),
        &ctx.accounts.token_program,
        deposit_amount,
    )?;

    Ok(())
}