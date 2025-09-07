use anchor_lang::prelude::*;

use crate::{
    states::config::Config,
    constants::CONFIG_SEED,
};

#[derive(Accounts)]
pub struct Configure<'info> {
    #[account(
        mut,
        seeds = [CONFIG_SEED],              
        bump
    )]
    pub config: Account<'info, Config>, 

    #[account(mut, constraint = authority.key() == config.authority)]
    pub authority: Signer<'info>,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct ConfigureField {
    bot_server: Option<Pubkey>,
    fee_wallet: Pubkey,
}

pub fn configure(
    ctx: Context<Configure>,
    field: ConfigureField
) -> Result<()> {
    let config = &mut ctx.accounts.config;

    if let Some(bot_server) = field.bot_server {
        config.bot_server = bot_server;
    }   

    Ok(())
}
