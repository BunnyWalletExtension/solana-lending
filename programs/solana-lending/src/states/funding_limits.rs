use anchor_lang::prelude::*;
use crate::errors::SolanaLendingError;

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct FundingWithdrawalLimits {
    pub min_received: u64,
    pub max_fee: u64,
    pub expected_shares: u64,
    pub expected_principal: u64,
    pub expected_fee_bps: u64,
    pub deadline_slot: u64,
}
impl FundingWithdrawalLimits {
    pub fn check_state(&self, shares: u64, principal: u64, protocol: Pubkey, expected_protocol: Pubkey, fee_bps: u64) -> Result<()> {
        require!(Clock::get()?.slot <= self.deadline_slot, SolanaLendingError::FundingExpired);
        require!(shares == self.expected_shares && principal == self.expected_principal && protocol == expected_protocol && fee_bps == self.expected_fee_bps, SolanaLendingError::FundingStateChanged);
        Ok(())
    }
    pub fn check_received(&self, received: u64, fee: u64) -> Result<()> {
        require!(received >= self.min_received, SolanaLendingError::FundingMinimumNotMet);
        require!(fee <= self.max_fee, SolanaLendingError::FundingFeeExceeded);
        Ok(())
    }
}

#[derive(Accounts)]
pub struct FundingDeadline<'info> {
    pub owner: Signer<'info>,
}

#[cfg(test)]
mod tests {
    use super::*;
    fn limits() -> FundingWithdrawalLimits { FundingWithdrawalLimits { min_received: 100, max_fee: 5, expected_shares: 10, expected_principal: 90, expected_fee_bps: 500, deadline_slot: 100 } }
    #[test]
    fn realized_amount_and_absolute_fee_are_both_bounded() {
        assert!(limits().check_received(100, 5).is_ok());
        assert!(limits().check_received(99, 0).is_err());
        assert!(limits().check_received(120, 6).is_err());
        assert!(limits().check_received(0, 0).is_err());
    }
}
