use anchor_lang::prelude::*;
use crate::{
    constants::{CONFIG_SEED, SMART_WALLET_SEED},
    states::{Config, SmartWallet},
    errors::SolanaLendingError
};
#[derive(Accounts)]
pub struct SwitchAgent<'info> {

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
    pub user: AccountInfo<'info>,

    #[account(mut)]
    pub bot: Signer<'info>,
    pub system_program: Program<'info, System>,
}

pub fn switch_agent(
    ctx : Context<SwitchAgent>, 
) -> Result<()> {
    let config = &ctx.accounts.config;
    let user = &ctx.accounts.user;
    let smart_wallet = &mut ctx.accounts.smart_wallet;

    if ctx.accounts.bot.key() != config.bot_server {
        return Err(SolanaLendingError::Unauthorized.into());
    }

    if smart_wallet.pending_switch_agent == false {
        return Err(SolanaLendingError::InvalidState.into());
    }

    if smart_wallet.agent == config.bot_server {
        smart_wallet.agent = user.key()
    } else {
        smart_wallet.agent = config.bot_server;
    }
    smart_wallet.pending_switch_agent = false;
    Ok(())
}