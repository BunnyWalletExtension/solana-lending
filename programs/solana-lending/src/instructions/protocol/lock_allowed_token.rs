use anchor_lang::prelude::*;
use anchor_spl::{
    token_interface::Mint,
    token::Token,
};  

use crate::{
    constants::{ALLOWED_TOKEN_SEED, CONFIG_SEED}, 
    states::{config::Config, AllowedToken},  
};

#[derive(Accounts)]
pub struct LockAllowedToken<'info> {
    #[account(
        mut,
        seeds = [CONFIG_SEED],
        bump
    )]
    pub config: Account<'info, Config>,         

    #[account(
        mut,
        seeds = [ALLOWED_TOKEN_SEED, token_mint.key().as_ref()],
        bump,
        constraint = allowed_token.token_mint == token_mint.key() 
    )]
    pub allowed_token: Account<'info, AllowedToken>,
    #[account(mut, constraint = authority.key() == config.authority)]
    pub authority: Signer<'info>,
    #[account(mut)]
    pub token_mint: InterfaceAccount<'info, Mint>,
    pub token_program: Program<'info, Token>,
}

pub fn lock_allowed_token(
    ctx: Context<LockAllowedToken>,
    is_lock: bool,
) -> Result<()> {
    let allowed_token = &mut ctx.accounts.allowed_token;

    if allowed_token.is_locked == is_lock {
        msg!("Token already in desired state: locked = {}", is_lock);
        return Ok(());
    }

    allowed_token.is_locked = is_lock;

    msg!(
        "{} token {}",
        if is_lock { "Locked" } else { "Unlocked" },
        allowed_token.token_mint
    );

    Ok(())
}
