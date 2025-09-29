use anchor_lang::prelude::*;
use crate::{
    constants::{CONFIG_SEED, SMART_WALLET_SEED},
    errors::SolanaLendingError, 
    states::{Config, SmartWallet}
};
#[derive(Accounts)]
pub struct RequestSwitchAgent<'info> {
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

    #[account(mut)]
    pub user: Signer<'info>,
    pub system_program: Program<'info, System>,
}

pub fn request_switch_agent(
    ctx : Context<RequestSwitchAgent>, 
) -> Result<()> {
    let user = &ctx.accounts.user;
    let smart_wallet = &mut ctx.accounts.smart_wallet;

    if smart_wallet.pending_switch_agent == true {
        return Err(SolanaLendingError::InvalidState.into());
    }

    if smart_wallet.authority != user.key() {
        return Err(SolanaLendingError::Unauthorized.into());
    }
    smart_wallet.pending_switch_agent = true;

    Ok(())
}