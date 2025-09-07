use anchor_lang::prelude::*;

#[account]
pub struct JupiterFeeConfig {
    pub simple_earn_performance_fee_percent: u64, 
    pub pro_earn_performance_fee_percent : u64,
    pub management_fee : u64,
}