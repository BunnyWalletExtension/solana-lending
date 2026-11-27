use anchor_lang::prelude::*;

#[error_code]
pub enum SolanaLendingError {
    #[msg("You are not authorized to perform this action.")]
    Unauthorized,

    #[msg("You are not the authorized agent of this smart wallet.")]
    UnauthorizedAgent,

    #[msg("The smart wallet is in an invalid state for this operation.")]
    InvalidState,

    #[msg("The specified token is already locked.")]
    TokenAlreadyLocked,

    #[msg("The provided token is not allowed.")]
    UnAllowedToken,

    #[msg("Failed to create smart wallet.")]
    SmartWalletCreationFailed,

    #[msg("The provided instruction is invalid.")]
    InvalidInstruction,

    #[msg("Invalid Program.")]
    InvalidProgram,

    #[msg("Overflow!")]
    Overflow,

    #[msg("Failed to get token balance.")]
    FailedToGetBalance,
    
    #[msg("The token has already been deposited to another protocol.")]
    TokenAlreadyDepositToAnotherProtocol,

    #[msg("Withdraw failed: received less than requested.")]
    InsufficientWithdrawAmount,

    #[msg("CPI call to Jupiter Lending Program failed.")]
    CpiToJupiterLendingProgramFailed,

    #[msg("CPI call to Save Lending Program failed.")]
    CpiToSaveLendingProgramFailed,

    #[msg("CPI call to Wasabi Lending Program failed.")]
    CpiToWasabiLendingProgramFailed,

    #[msg("Performance fee must not exceed 10000 basis points.")]
    InvalidFeePercent,

    #[msg("Funding review expired.")]
    FundingExpired,
    #[msg("Funding source or fee policy changed; review again.")]
    FundingStateChanged,
    #[msg("Redeemed assets are below the approved minimum.")]
    FundingMinimumNotMet,
    #[msg("Performance fee exceeds the approved maximum.")]
    FundingFeeExceeded,
}