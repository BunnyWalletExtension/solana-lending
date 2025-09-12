#![allow(unexpected_cfgs)]
use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod instructions;
pub mod states;
pub mod utils;

use instructions::*;
use states::*;
declare_id!("6nrq3sSQsjTyJuqbGTfwUhKAtbJPwqrboj1H9BJCzVYT");

#[program]
pub mod solana_lending {
    use super::*;

    //protocol instructions
     pub fn initialize(
        ctx: Context<Initialize>,
        bot_server: Pubkey,
        fee_wallet: Pubkey,
    ) -> Result<()> {
        instructions::protocol::initialize::initialize(
            ctx, 
            bot_server,
            fee_wallet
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

    pub fn add_allowed_token(
        ctx: Context<AddAllowedToken>,
    ) -> Result<()> {
        instructions::protocol::add_allowed_token::add_allowed_token(ctx)
    }

    pub fn lock_allowed_token(
        ctx: Context<LockAllowedToken>,
        is_lock: bool,
    ) -> Result<()> {
        instructions::protocol::lock_allowed_token::lock_allowed_token(
            ctx,
            is_lock
        )
    }

    // update fee config 
    // Jupiter 
     pub fn update_jupiter_fee_config(
        ctx: Context<UpdateJupiterFeeConfig>,
        simple_earn_performance_fee_percent : u64,
        pro_earn_performance_fee_percent : u64,
        management_fee : u64
    ) -> Result<()> {
        instructions::protocol::lending::jupiter::update_jupiter_fee_config(
            ctx,
            simple_earn_performance_fee_percent,
            pro_earn_performance_fee_percent,
            management_fee,
        )
    }

    // Save 
     pub fn update_save_fee_config(
        ctx: Context<UpdateSaveFeeConfig>,
        simple_earn_performance_fee_percent : u64,
        pro_earn_performance_fee_percent : u64,
        management_fee : u64
    ) -> Result<()> {
        instructions::protocol::lending::save::update_save_fee_config(
            ctx,
            simple_earn_performance_fee_percent,
            pro_earn_performance_fee_percent,
            management_fee,
        )
    }

    // Wasabi 
     pub fn update_wasabi_fee_config(
        ctx: Context<UpdateWasabiFeeConfig>,
        simple_earn_performance_fee_percent : u64,
        pro_earn_performance_fee_percent : u64,
        management_fee : u64
    ) -> Result<()> {
        instructions::protocol::lending::wasabi::update_wasabi_fee_config(
            ctx,
            simple_earn_performance_fee_percent,
            pro_earn_performance_fee_percent,
            management_fee,
        )
    }

    // withdraw_fee 
    // Jupiter 
    pub fn jupiter_withdraw_fee(
        ctx : Context<JupiterWithdrawFee>, 
    ) -> Result<()> {
        instructions::protocol::lending::jupiter::jupiter_withdraw_fee(
            ctx, 
        )
    }

    // Save 
     pub fn save_withdraw_fee(
        ctx : Context<SaveWithdrawFee>, 
    ) -> Result<()> {
        instructions::protocol::lending::save::save_withdraw_fee(
            ctx, 
        )
    }
    // Wasabi 
     pub fn wasabi_withdraw_fee(
        ctx : Context<WasabiWithdrawFee>, 
    ) -> Result<()> {
        instructions::protocol::lending::wasabi::wasabi_withdraw_fee(
            ctx, 
        )
    }

    // user instructions
    // init smart wallet for user
    pub fn init_smart_wallet(ctx: Context<InitSmartWallet>) -> Result<()> {
        instructions::user::init_smart_wallet::init_smart_wallet(ctx) 
    }

    pub fn switch_agent(ctx: Context<SwichAgent>) -> Result<()> {
        instructions::user::switch_agent::switch_agent(ctx)
    }

    // deposit token from normal wallet to smart wallet 
    pub fn deposit_to_smart_wallet(ctx: Context<DepositToSmartWallet>) -> Result<()> {
        instructions::user::deposit_to_smart_wallet::deposit_to_smart_wallet(ctx)
    }

    pub fn execute_instruction(
        ctx: Context<ExecuteInstruction>,
        program_id: Pubkey,
        account : Vec<InstructionAccountMeta>,
        data: Vec<u8>,
    ) -> Result<()> {
        instructions::user::execute_instruction::execute_instruction(
            ctx,
            program_id,
            account,
            data,
        )
    }

    pub fn user_deposit_to_jupiter(
        ctx : Context<UserDepositToJupiter>, 
    ) -> Result<()> {
        instructions::user::lending::jupiter::deposit(
            ctx, 
        )
    }

    pub fn user_withdraw_from_jupiter(
        ctx : Context<UserWithdrawFromJupiter>, 
    ) -> Result<()> {
        instructions::user::lending::jupiter::withdraw(
            ctx, 
        )
    }

    pub fn user_deposit_to_save(
        ctx : Context<UserDepositToSave>
    ) -> Result<()> {
        instructions::user::lending::save::deposit(
            ctx,
        )
    }

    pub fn user_withdraw_from_save(
        ctx : Context<UserWithdrawFromSave>
    ) -> Result<()> {
        instructions::user::lending::save::withdraw(
            ctx,
        )
    }

    pub fn user_deposit_to_wasabi(
        ctx : Context<UserDepositToWasabi>, 
    ) -> Result<()> {
        instructions::user::lending::wasabi::deposit(
            ctx, 
        )
    }

    pub fn user_withdraw_from_wasabi(
        ctx : Context<UserWithdrawFromWasabi>, 
    ) -> Result<()> {
        instructions::user::lending::wasabi::withdraw(
            ctx, 
        )
    }
    
    // bot instrucstion 
    pub fn bot_deposit_to_jupiter(
        ctx : Context<BotDepositToJupiter>, 
    ) -> Result<()> {
        instructions::bot::lending::jupiter::deposit(
            ctx, 
        )
    }

    pub fn bot_withdraw_from_jupiter(
        ctx : Context<BotWithdrawFromJupiter>, 
    ) -> Result<()> {
        instructions::bot::lending::jupiter::withdraw(
            ctx, 
        )
    }

    pub fn bot_deposit_to_save(
        ctx : Context<BotDepositToSave>,
    ) -> Result<()> {
        instructions::bot::lending::save::deposit(
            ctx,
        )
    }

    pub fn bot_withdraw_from_save(
        ctx : Context<BotWithdrawFromSave>,
    ) -> Result<()> {
        instructions::bot::lending::save::withdraw(
            ctx,
        )
    }
}

