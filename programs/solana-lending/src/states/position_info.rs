use anchor_lang::prelude::*;

#[account]
pub struct PositionInfo {
    pub protocol : Pubkey,
    pub total_deposited: u64,               
    pub performance_fee_paid: u64,
}