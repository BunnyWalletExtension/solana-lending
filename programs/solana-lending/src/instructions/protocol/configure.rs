use anchor_lang::prelude::*;

use crate::{
    constants::CONFIG_SEED,
    states::config::Config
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
    fee_wallet: Option<Pubkey>,
    fee_token_mint : Option<Pubkey>,
    fee_amount : Option<u64>,
}

pub fn configure(
    ctx: Context<Configure>,
    field: ConfigureField
) -> Result<()> {
    let config = &mut ctx.accounts.config;

    if let Some(bot_server) = field.bot_server {
        config.bot_server = bot_server;
    }   

    if let Some(fee_wallet) = field.fee_wallet {
        config.fee_wallet = fee_wallet;
    }   

    if let Some(fee_token_mint) = field.fee_token_mint {
        config.fee_token_mint = fee_token_mint;
    }

    if let Some(fee_amount) = field.fee_amount {
        config.fee_amount = fee_amount;
    }

    Ok(())
}
