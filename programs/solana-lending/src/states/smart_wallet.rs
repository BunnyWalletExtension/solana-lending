use anchor_lang::prelude::*;

#[account]
pub struct SmartWallet {
    pub authority: Pubkey,
    pub agent : Pubkey,
    pub bump: u8,
}