use anchor_lang::prelude::*;

#[error_code]
pub enum SolanaLendingError {
    #[msg("You are not authorized to perform this action.")]
    Unauthorized,

    #[msg("The specified token is already locked.")]
    TokenAlreadyLocked,
}