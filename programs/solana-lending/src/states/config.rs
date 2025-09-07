use anchor_lang::prelude::*;

#[account]
pub struct Config {
    pub authority: Pubkey,
    pub bot_server: Pubkey,
    pub fee_wallet: Pubkey,
}