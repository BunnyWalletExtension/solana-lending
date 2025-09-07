use anchor_lang::prelude::*;
use crate::{
    constants::{CONFIG_SEED, SMART_WALLET_SEED},
    states::{Config, SmartWallet}
};
#[derive(Accounts)]
pub struct SwichAgent<'info> {

    #[account(
        seeds = [CONFIG_SEED],
        bump,
    )]
    pub config: Account<'info, Config>,

    #[account(
        mut,
        seeds = [SMART_WALLET_SEED, user.key().as_ref()],
        bump
    )]
    pub smart_wallet: Account<'info, SmartWallet>,

    ///CHECK:
    #[account(mut)]
    pub user: Signer<'info>,
    pub system_program: Program<'info, System>,
}

pub fn switch_agent(
    ctx : Context<SwichAgent>, 
) -> Result<()> {
    let config = &ctx.accounts.config;
    let user = &ctx.accounts.user;
    let smart_wallet = &mut ctx.accounts.smart_wallet;

    if smart_wallet.agent == config.bot_server {
        smart_wallet.agent = user.key()
    } else {
        smart_wallet.agent = config.bot_server;
    }
    Ok(())
}