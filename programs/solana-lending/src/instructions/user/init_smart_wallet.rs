use anchor_lang::prelude::*;
use crate::{
    constants::{CONFIG_SEED, SMART_WALLET_SEED},
    states::{Config, SmartWallet},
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

    #[account(mut)]
    pub user: Signer<'info>,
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
    smart_wallet.agent = config.bot_server.key(); 

    msg!("Smart wallet initialized for user: {}", user.key());

    Ok(())
}