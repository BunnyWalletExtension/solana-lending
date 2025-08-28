#![allow(unexpected_cfgs)]
use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod instructions;
pub mod states;
pub mod utils;

use instructions::*;
use states::*;
declare_id!("GHhRjTcsU5nZzo5pq1edMt1QGtWhVvBn1UfQH7RDjNyY");

#[program]
pub mod solana_lending {
    use super::*;

    //protocol instructions
     pub fn initialize(
        ctx: Context<Initialize>,
        bot_server: Pubkey,
    ) -> Result<()> {
        instructions::protocol::initialize::initialize(
            ctx, 
            bot_server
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
        fee_wallet : Pubkey,
        simple_earn_performance_fee_percent : u64,
        pro_earn_performance_fee_percent : u64,
        management_fee : u64
    ) -> Result<()> {
        instructions::protocol::lending::jupiter::update_jupiter_fee_config(
            ctx,
            fee_wallet,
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

    // user instructions
    // init smart wallet for user
    pub fn init_smart_wallet(ctx: Context<InitSmartWallet>) -> Result<()> {
        instructions::user::init_smart_wallet::init_smart_wallet(ctx) 
    }

    // deposit token from normal wallet to smart wallet 
    pub fn deposit(ctx: Context<Deposit>, deposit_amount: u64) -> Result<()> {
        instructions::user::deposit::deposit(ctx, deposit_amount)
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

    pub fn deposit_jupiter(
        ctx : Context<DepositJupiter>, 
        deposit_amount: u64
    ) -> Result<()> {
        instructions::user::lending::jupiter::deposit_jupiter(
            ctx, 
            deposit_amount
        )
    }

    pub fn withdraw_jupiter(
        ctx : Context<WithdrawJupiter>, 
        withdraw_amount: u64
    ) -> Result<()> {
        instructions::user::lending::jupiter::withdraw_jupiter(
            ctx, 
            withdraw_amount
        )
    }
}

