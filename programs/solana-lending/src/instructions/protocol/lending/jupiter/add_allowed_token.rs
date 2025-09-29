use anchor_lang::prelude::*;
use anchor_spl::token_interface::Mint;

use crate::{
    constants::{ALLOWED_TOKEN_SEED, CONFIG_SEED, JUPITER_LEND_SEED}, 
    states::{config::Config, AllowedToken}
};

#[derive(Accounts)]
pub struct AddJupiterAllowedToken<'info> {
    #[account(
        mut,
        seeds = [CONFIG_SEED],
        bump
    )]
    pub config: Account<'info, Config>,
    
    #[account(
        init,
        payer = authority,
        space = 8 + std::mem::size_of::<AllowedToken>(),
        seeds = [JUPITER_LEND_SEED, ALLOWED_TOKEN_SEED, token_mint.key().as_ref()],
        bump
    )]
    pub allowed_token: Account<'info, AllowedToken>,

    #[account(mut, constraint = authority.key() == config.authority)]
    pub authority: Signer<'info>,

    #[account(mut)]
    pub token_mint: InterfaceAccount<'info, Mint>,
    pub system_program: Program<'info, System>,
}

pub fn add_allowed_token(
    ctx: Context<AddJupiterAllowedToken>,
) -> Result<()> {
    
    let allowed_token = &mut ctx.accounts.allowed_token;
    allowed_token.token_mint = ctx.accounts.token_mint.key();
    allowed_token.is_locked = false;

    msg!("Allowed token added: {}", allowed_token.token_mint);
    Ok(())
}