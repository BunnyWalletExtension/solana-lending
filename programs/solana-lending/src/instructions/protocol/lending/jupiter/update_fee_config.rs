use anchor_lang::prelude::*;

use crate::{
    constants::{CONFIG_SEED, FEE_CONFIG_SEED, JUPITER_LEND_SEED},
    instructions::{JupiterFeeConfig}, 
    states::Config
};

#[derive(Accounts)]
pub struct UpdateJupiterFeeConfig<'info> {
    #[account(
        seeds = [CONFIG_SEED],
        bump
    )]
    pub config: Account<'info, Config>,

    #[account(
        init_if_needed,
        payer = authority,
        space = 8 + std::mem::size_of::<JupiterFeeConfig>(),
        seeds = [JUPITER_LEND_SEED, FEE_CONFIG_SEED],
        bump
    )]
    pub fee_config: Account<'info, JupiterFeeConfig>,

    #[account(mut, constraint = authority.key() == config.authority)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

pub fn update_jupiter_fee_config (
    ctx : Context<UpdateJupiterFeeConfig>,
    simple_earn_performance_fee_percent : u64,
    pro_earn_performance_fee_percent : u64,
) -> Result<()> {

    require!(
        simple_earn_performance_fee_percent <= 10_000
            && pro_earn_performance_fee_percent <= 10_000,
        crate::errors::SolanaLendingError::InvalidFeePercent
    );
    let fee_config = &mut ctx.accounts.fee_config;
    fee_config.simple_earn_performance_fee_percent = simple_earn_performance_fee_percent;
    fee_config.pro_earn_performance_fee_percent = pro_earn_performance_fee_percent;

    Ok(())
}