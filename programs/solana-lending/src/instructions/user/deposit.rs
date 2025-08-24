use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken, token::{self, Token}, token_interface::{Mint, TokenAccount}
};

use crate::{
    constants::SMART_WALLET_SEED,
    states::SmartWallet,
    utils::token_transfer_user,
};

#[derive(Accounts)]
pub struct Deposit<'info> {
    #[account(
        mut,
        seeds = [SMART_WALLET_SEED, user.key().as_ref()],
        bump
    )]
    pub smart_wallet: Box<Account<'info, SmartWallet>>,

    #[account(
        mut,
        associated_token::mint = token_mint,
        associated_token::authority = smart_wallet,
    )]
    pub smart_wallet_token_ata: Box<InterfaceAccount<'info, TokenAccount>>,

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

pub fn deposit(
    ctx: Context<Deposit>,
    deposit_amount: u64,
) -> Result<()> {
    
    token_transfer_user(
        ctx.accounts.user_token_ata.to_account_info(),
        &ctx.accounts.user,
        ctx.accounts.smart_wallet_token_ata.to_account_info(),
        &ctx.accounts.token_program,
        deposit_amount,
    )?;
    Ok(())
}