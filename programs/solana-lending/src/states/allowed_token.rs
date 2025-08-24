use anchor_lang::prelude::*;

#[account]
pub struct AllowedToken {
    pub token_mint: Pubkey,
    pub is_locked: bool,
}