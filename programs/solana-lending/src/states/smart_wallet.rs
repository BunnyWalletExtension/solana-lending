use anchor_lang::prelude::*;

#[account]
pub struct SmartWallet {
    pub authority: Pubkey,
    pub agent : Pubkey,
    pub pending_switch_agent : bool,
    pub bump: u8,
}