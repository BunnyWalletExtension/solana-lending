use anchor_lang::prelude::*;

use crate::{
    constants::{CONFIG_SEED, FEE_CONFIG_SEED, SAVE_LEND_SEED},
    instructions::{SaveFeeConfig}, 
    states::Config
};

#[derive(Accounts)]
pub struct UpdateSaveFeeConfig<'info> {
    #[account(
        seeds = [CONFIG_SEED],
        bump
    )]
    pub config: Account<'info, Config>,

    #[account(
        init_if_needed,
        payer = authority,
        space = 8 + std::mem::size_of::<SaveFeeConfig>(),
        seeds = [SAVE_LEND_SEED, FEE_CONFIG_SEED],
        bump
    )]
    pub fee_config: Account<'info, SaveFeeConfig>,

    #[account(mut, constraint = authority.key() == config.authority)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

pub fn update_save_fee_config (
    ctx : Context<UpdateSaveFeeConfig>,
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