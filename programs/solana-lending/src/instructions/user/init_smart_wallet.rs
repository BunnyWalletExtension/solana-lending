use anchor_lang::{prelude::*, system_program};
use anchor_spl::{ 
    token::Token, 
    token_interface::{Mint, TokenAccount}
};
use crate::{
    constants::{BANK_SMART_WALLET_SEED, CONFIG_SEED, SMART_WALLET_SEED},
    errors::SolanaLendingError, 
    states::{Config, SmartWallet}, utils::token_transfer_user,
};

#[derive(Accounts)]
pub struct InitSmartWallet<'info> {
    #[account(
        seeds = [CONFIG_SEED],
        bump,
    )]
    pub config: Account<'info, Config>,

    #[account(
        init,
        payer = user,
        space = 8 + std::mem::size_of::<SmartWallet>(),
        seeds = [SMART_WALLET_SEED, user.key().as_ref()],
        bump
    )]
    pub smart_wallet: Account<'info, SmartWallet>,

    ///CHECK:
    #[account(
        init, 
        payer = user,
        space = 0,
        seeds = [BANK_SMART_WALLET_SEED, user.key().as_ref()],
        bump,
        owner = system_program::ID,
    )]
    pub bank_smart_wallet: UncheckedAccount<'info>,

    ///CHECK:
    #[account(address = config.fee_wallet)]
    pub fee_wallet: AccountInfo<'info>,

    #[account(
        mut,
        associated_token::mint = token_mint,
        associated_token::authority = fee_wallet,
    )]
    pub fee_wallet_token_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        associated_token::mint = token_mint,
        associated_token::authority = user,
    )]
    pub user_token_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(mut)]
    pub user: Signer<'info>,

    #[account(mut, constraint = config.fee_token_mint == token_mint.key())] 
    pub token_mint: InterfaceAccount<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn init_smart_wallet(
    ctx: Context<InitSmartWallet>,
) -> Result<()> {
    let config = &ctx.accounts.config;
    let smart_wallet = &mut ctx.accounts.smart_wallet;
    let user = &ctx.accounts.user;

    // Initialize the smart wallet state
    smart_wallet.authority = user.key();
    smart_wallet.agent = user.key(); 
    smart_wallet.pending_switch_agent = false;
    smart_wallet.bump = ctx.bumps.bank_smart_wallet;

    token_transfer_user(
        ctx.accounts.user_token_ata.to_account_info(), 
        &ctx.accounts.user, 
        ctx.accounts.fee_wallet_token_ata.to_account_info(), 
        &ctx.accounts.token_program, 
        config.fee_amount
    ).map_err(|_|SolanaLendingError::SmartWalletCreationFailed)?;

    msg!("Smart wallet initialized for user: {}", user.key());

    Ok(())
}