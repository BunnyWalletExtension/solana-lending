#![allow(unexpected_cfgs)]
use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod instructions;
pub mod states;
pub mod utils;

use instructions::*;
use states::*;
declare_id!("2SA95A2LaKELTXoBTgsLc3cEcQ2ugfVwnTVhZmX7t4vL");

#[program]
pub mod solana_lending {
    use super::*;

    //protocol instructions
     pub fn initialize(
        ctx: Context<Initialize>,
        bot_server: Pubkey,
        fee_wallet: Pubkey,
        fee_token_mint: Pubkey,
        fee_amount: u64,
    ) -> Result<()> {
        instructions::protocol::initialize::initialize(
            ctx, 
            bot_server,
            fee_wallet,
            fee_token_mint,
            fee_amount,
        )
    }

    pub fn configure(
        ctx: Context<Configure>,
        field : ConfigureField,
    ) -> Result<()> {
        instructions::protocol::configure::configure(
            ctx,
            field
        )
    }

    pub fn switch_agent(ctx: Context<SwitchAgent>) -> Result<()> {
        instructions::protocol::switch_agent::switch_agent(ctx)
    }

    // Jupiter 
     pub fn update_jupiter_fee_config(
        ctx: Context<UpdateJupiterFeeConfig>,
        simple_earn_performance_fee_percent : u64,
        pro_earn_performance_fee_percent : u64,
    ) -> Result<()> {
        instructions::protocol::lending::jupiter::update_jupiter_fee_config(
            ctx,
            simple_earn_performance_fee_percent,
            pro_earn_performance_fee_percent,
        )
    }

    pub fn add_jupiter_allowed_token(
        ctx: Context<AddJupiterAllowedToken>,
    ) -> Result<()> {
        instructions::protocol::lending::jupiter::add_allowed_token::add_allowed_token(ctx)
    }

    pub fn lock_jupiter_allowed_token(
        ctx: Context<LockJupiterAllowedToken>,
        is_lock: bool
    ) -> Result<()> {
        instructions::protocol::lending::jupiter::lock_allowed_token::lock_allowed_token(
            ctx,
            is_lock
        )
    }

    // Save 
     pub fn update_save_fee_config(
        ctx: Context<UpdateSaveFeeConfig>,
        simple_earn_performance_fee_percent : u64,
        pro_earn_performance_fee_percent : u64
    ) -> Result<()> {
        instructions::protocol::lending::save::update_save_fee_config(
            ctx,
            simple_earn_performance_fee_percent,
            pro_earn_performance_fee_percent,
        )
    }

    pub fn add_save_allowed_token(
        ctx: Context<AddSaveAllowedToken>
    ) -> Result<()> {
        instructions::protocol::lending::save::add_allowed_token::add_allowed_token(ctx)
    }

    pub fn lock_save_allowed_token(
        ctx: Context<LockSaveAllowedToken>,
        is_lock: bool
    ) -> Result<()> {
        instructions::protocol::lending::save::lock_allowed_token::lock_allowed_token(
            ctx,
            is_lock
        )
    }

    // Wasabi 
     pub fn update_wasabi_fee_config(
        ctx: Context<UpdateWasabiFeeConfig>,
        simple_earn_performance_fee_percent : u64,
        pro_earn_performance_fee_percent : u64
    ) -> Result<()> {
        instructions::protocol::lending::wasabi::update_wasabi_fee_config(
            ctx,
            simple_earn_performance_fee_percent,
            pro_earn_performance_fee_percent,
        )
    }

    pub fn add_wasabi_allowed_token(
        ctx: Context<AddWasabiAllowedToken>,
    ) -> Result<()> {
        instructions::protocol::lending::wasabi::add_allowed_token::add_allowed_token(ctx)
    }

    pub fn lock_wasabi_allowed_token(
        ctx: Context<LockWasabiAllowedToken>,
        is_lock: bool
    ) -> Result<()> {
        instructions::protocol::lending::wasabi::lock_allowed_token::lock_allowed_token(
            ctx,
            is_lock
        )
    }

    // user instructions
    // init smart wallet for user
    pub fn init_smart_wallet(ctx: Context<InitSmartWallet>) -> Result<()> {
        instructions::user::init_smart_wallet::init_smart_wallet(ctx) 
    }

    pub fn request_switch_agent(ctx: Context<RequestSwitchAgent>) -> Result<()> {
        instructions::user::request_switch_agent::request_switch_agent(ctx)
    }

    // deposit token from normal wallet to smart wallet 
    pub fn deposit_to_smart_wallet(ctx: Context<DepositToSmartWallet>) -> Result<()> {
        instructions::user::deposit_to_smart_wallet::deposit_to_smart_wallet(ctx)
    }

    pub fn execute_instruction(
        ctx: Context<ExecuteInstruction>,
        program_id: Pubkey,
        account : Vec<InstructionAccountMeta>,
        data: Vec<u8>
    ) -> Result<()> {
        instructions::user::execute_instruction::execute_instruction(
            ctx,
            program_id,
            account,
            data,
        )
    }

    pub fn deposit_to_jupiter(
        ctx : Context<DepositToJupiter>, 
        deposit_amount : u64
    ) -> Result<()> {
        instructions::user::lending::jupiter::deposit(
            ctx, 
            deposit_amount,
        )
    }

    pub fn withdraw_from_jupiter(
        ctx : Context<WithdrawFromJupiter>, 
        withdraw_amount : u64
    ) -> Result<()> {
        instructions::user::lending::jupiter::withdraw(
            ctx, 
            withdraw_amount
        )
    }

    pub fn deposit_to_save(
        ctx : Context<DepositToSave>,
        deposit_amount : u64,
    ) -> Result<()> {
        instructions::user::lending::save::deposit(
            ctx,
            deposit_amount,
        )
    }

    pub fn withdraw_from_save(
        ctx : Context<WithdrawFromSave>,
        withdraw_amount : u64
    ) -> Result<()> {
        instructions::user::lending::save::withdraw(
            ctx,
            withdraw_amount
        )
    }

    pub fn deposit_to_wasabi(
        ctx : Context<DepositToWasabi>, 
        deposit_amount : u64
    ) -> Result<()> {
        instructions::user::lending::wasabi::deposit(
            ctx, 
            deposit_amount
        )
    }

    pub fn withdraw_from_wasabi(
        ctx : Context<WithdrawFromWasabi>, 
        withdraw_amount : u64
    ) -> Result<()> {
        instructions::user::lending::wasabi::withdraw(
            ctx, 
            withdraw_amount
        )
    }
    
    pub fn withdraw_from_jupiter_with_limits(ctx: Context<WithdrawFromJupiter>, withdraw_amount: u64, limits: FundingWithdrawalLimits) -> Result<()> {
        instructions::user::lending::jupiter::withdraw::withdraw_with_limits(ctx, withdraw_amount, Some(limits))
    }

    pub fn withdraw_from_save_with_limits(ctx: Context<WithdrawFromSave>, withdraw_amount: u64, limits: FundingWithdrawalLimits) -> Result<()> {
        instructions::user::lending::save::withdraw::withdraw_with_limits(ctx, withdraw_amount, Some(limits))
    }

    pub fn withdraw_from_wasabi_with_limits(ctx: Context<WithdrawFromWasabi>, withdraw_amount: u64, limits: FundingWithdrawalLimits) -> Result<()> {
        instructions::user::lending::wasabi::withdraw::withdraw_with_limits(ctx, withdraw_amount, Some(limits))
    }

    pub fn check_funding_deadline(_ctx: Context<FundingDeadline>, deadline_slot: u64) -> Result<()> {
        require!(Clock::get()?.slot <= deadline_slot, errors::SolanaLendingError::FundingExpired);
        Ok(())
    }

}

