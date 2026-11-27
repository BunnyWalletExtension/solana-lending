use anchor_lang::{
    prelude::*, 
    solana_program::{instruction::Instruction, program::invoke_signed}, 
    system_program
};
use anchor_spl::{
    associated_token::AssociatedToken, 
    token::Token, 
    token_interface::{Mint, TokenAccount}
};
use crate::{
    constants::{ALLOWED_TOKEN_SEED, BANK_SMART_WALLET_SEED, CONFIG_SEED, FEE_CONFIG_SEED, JUPITER_LENDING_PROGRAM, JUPITER_LEND_SEED, POSITION_INFO_SEED, SMART_WALLET_SEED}, 
    errors::SolanaLendingError, 
    instructions::{JupiterFeeConfig}, 
    states::{AllowedToken, Config, PositionInfo, SmartWallet}, 
    utils::token_transfer_with_signer
};

#[derive(Accounts)]
pub struct WithdrawFromJupiter<'info> {
    #[account(
        seeds = [CONFIG_SEED],
        bump
    )]
    pub config: Box<Account<'info, Config>>,

    #[account(
        seeds = [SMART_WALLET_SEED, user.key().as_ref()],
        bump
    )]
    pub smart_wallet: Box<Account<'info, SmartWallet>>,

    ///CHECK:
    #[account(
        mut,
        seeds = [BANK_SMART_WALLET_SEED, user.key().as_ref()],
        bump,
        owner = system_program::ID,
    )]
    pub bank_smart_wallet: UncheckedAccount<'info>,

    #[account(
        mut,
        associated_token::mint = token_mint,
        associated_token::authority = bank_smart_wallet,
    )]
    pub bank_smart_wallet_token_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
        mut,
        associated_token::mint = ftoken_mint,
        associated_token::authority = bank_smart_wallet,
    )]
    pub bank_smart_wallet_ftoken_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
       seeds = [JUPITER_LEND_SEED, FEE_CONFIG_SEED],
        bump
    )]
    pub fee_config: Box<Account<'info, JupiterFeeConfig>>,

    ///CHECK:
    #[account(address = config.fee_wallet)]
    pub fee_wallet: AccountInfo<'info>,

    #[account(
        mut,
        associated_token::mint = token_mint,
        associated_token::authority = fee_wallet,
    )]
    pub fee_wallet_token_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    ///CHECK:
    #[account(
        seeds = [JUPITER_LEND_SEED, ALLOWED_TOKEN_SEED, token_mint.key().as_ref()],
        bump,
    )]
    pub allowed_token : AccountInfo<'info>,

    #[account(
        mut,
        seeds = [POSITION_INFO_SEED, user.key().as_ref(), token_mint.key().as_ref()],
        bump
    )]
    pub position_info: Box<Account<'info, PositionInfo>>,

    // Jupiter protocol accounts
    ///CHECK:
    #[account(mut)]
    pub lending_admin: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub lending: AccountInfo<'info>,

    // Jupiter liquidity protocol accounts
    ///CHECK:
    #[account(mut)]
    pub supply_token_reserves_liquidity: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub lending_supply_position_on_liquidity: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub rate_model: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub vault: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub claim_account: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub liquidity: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub liquidity_program: AccountInfo<'info>,

    // Jupiter rewards and programs
    ///CHECK:
    #[account(mut)]
    pub rewards_rate_model: AccountInfo<'info>,

    // Target lending program
    ///CHECK:
    pub jupiter_lending_program: UncheckedAccount<'info>,

    ///CHECK:
    pub user : AccountInfo<'info>,

    #[account(mut)]
    pub agent: Signer<'info>,
    
    #[account(mut)]
    pub ftoken_mint: Box<InterfaceAccount<'info, Mint>>,
    pub token_mint: Box<InterfaceAccount<'info, Mint>>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

fn get_deposit_discriminator() -> Vec<u8> {
    // discriminator = sha256("global:deposit")[0..8]
    vec![242, 35, 198, 137, 82, 225, 242, 182]
}

fn get_withdraw_discriminator() -> Vec<u8> {
    // discriminator = sha256("global:withdraw")[0..8]
    vec![183, 18, 70, 156, 148, 109, 161, 34]
}

pub fn withdraw(ctx: Context<WithdrawFromJupiter>, withdraw_amount: u64) -> Result<()> {
    withdraw_with_limits(ctx, withdraw_amount, None)
}

pub fn withdraw_with_limits(ctx: Context<WithdrawFromJupiter>, withdraw_amount: u64, limits: Option<crate::states::FundingWithdrawalLimits>) -> Result<()> {
    if let Some(ref bounds) = limits {
        let fee_bps = if ctx.accounts.smart_wallet.agent != ctx.accounts.user.key() { ctx.accounts.fee_config.pro_earn_performance_fee_percent } else { ctx.accounts.fee_config.simple_earn_performance_fee_percent };
        bounds.check_state(ctx.accounts.bank_smart_wallet_ftoken_ata.amount, ctx.accounts.position_info.total_deposited, ctx.accounts.position_info.protocol, JUPITER_LENDING_PROGRAM, fee_bps)?;
    }
    let config = &ctx.accounts.config;
    let fee_config = &ctx.accounts.fee_config;
    let smart_wallet = &ctx.accounts.smart_wallet;
    let agent = &ctx.accounts.agent;
    let user = &ctx.accounts.user;
    let bank_smart_wallet = &ctx.accounts.bank_smart_wallet;
    let jupiter_lending_program = &ctx.accounts.jupiter_lending_program;
    let allowed_token = &ctx.accounts.allowed_token;
    let position_info = &mut ctx.accounts.position_info;
   
    if user.key() != agent.key()
        && (smart_wallet.agent != agent.key() || config.bot_server != agent.key())
    {
        return Err(SolanaLendingError::UnauthorizedAgent.into());
    }

    // get token balance before withdraw token from Jupiter
    let token_balance_before = ctx.accounts.bank_smart_wallet_token_ata.amount;

    let allowed_token_data = AllowedToken::try_deserialize(
        &mut &allowed_token.data.borrow()[..]
    )?;

    if allowed_token_data.is_locked {
        return Err(SolanaLendingError::TokenAlreadyLocked.into());
    }

    if jupiter_lending_program.key() != JUPITER_LENDING_PROGRAM {
        return Err(SolanaLendingError::InvalidProgram.into());
    }

    // withdraw 
    //let ftoken_balance = &ctx.accounts.bank_smart_wallet_ftoken_ata.amount;
    let mut withdraw_instruction_data = get_withdraw_discriminator();
    withdraw_instruction_data.extend_from_slice(&u64::MAX.to_le_bytes());

    let account_metas = vec![
        // signer (mutable, signer)
        AccountMeta::new(bank_smart_wallet.key(), true),
        // owner_token_account (mutable) - user's fToken account
        AccountMeta::new(ctx.accounts.bank_smart_wallet_ftoken_ata.key(), false),
        // recipient_token_account (mutable) - user's underlying token account
        AccountMeta::new(ctx.accounts.bank_smart_wallet_token_ata.key(), false),
        // lending_admin (readonly)
        AccountMeta::new_readonly(ctx.accounts.lending_admin.key(), false),
        // lending (mutable)
        AccountMeta::new(ctx.accounts.lending.key(), false),
        // mint (readonly) - underlying token mint
        AccountMeta::new_readonly(ctx.accounts.token_mint.key(), false),
        // f_token_mint (mutable)
        AccountMeta::new(ctx.accounts.ftoken_mint.key(), false),
        // supply_token_reserves_liquidity (mutable)
        AccountMeta::new(ctx.accounts.supply_token_reserves_liquidity.key(), false),
        // lending_supply_position_on_liquidity (mutable)
        AccountMeta::new(ctx.accounts.lending_supply_position_on_liquidity.key(), false),
        // rate_model (readonly)
        AccountMeta::new_readonly(ctx.accounts.rate_model.key(), false),
        // vault (mutable)
        AccountMeta::new(ctx.accounts.vault.key(), false),
        // claim_account (mutable)
        AccountMeta::new(ctx.accounts.claim_account.key(), false),
        // liquidity (mutable)
        AccountMeta::new(ctx.accounts.liquidity.key(), false),
        // liquidity_program (mutable)
        AccountMeta::new(ctx.accounts.liquidity_program.key(), false),
        // rewards_rate_model (readonly)
        AccountMeta::new_readonly(ctx.accounts.rewards_rate_model.key(), false),
        // token_program
        AccountMeta::new_readonly(ctx.accounts.token_program.key(), false),
        // associated_token_program
        AccountMeta::new_readonly(ctx.accounts.associated_token_program.key(), false),
        // system_program
        AccountMeta::new_readonly(ctx.accounts.system_program.key(), false),
    ];

    let withdraw_instruction = Instruction {
        program_id : jupiter_lending_program.key(),
        accounts : account_metas,
        data : withdraw_instruction_data,
    };

    let authority = ctx.accounts.user.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        BANK_SMART_WALLET_SEED,
        authority.as_ref(),
        &[ctx.accounts.smart_wallet.bump],
    ]];

    invoke_signed(
        &withdraw_instruction, 
        &[
            ctx.accounts.bank_smart_wallet.to_account_info(),
            ctx.accounts.bank_smart_wallet_ftoken_ata.to_account_info(),
            ctx.accounts.bank_smart_wallet_token_ata.to_account_info(),
            ctx.accounts.lending_admin.to_account_info(),
            ctx.accounts.lending.to_account_info(),
            ctx.accounts.token_mint.to_account_info(),
            ctx.accounts.ftoken_mint.to_account_info(),
            ctx.accounts.supply_token_reserves_liquidity.to_account_info(),
            ctx.accounts.lending_supply_position_on_liquidity.to_account_info(),
            ctx.accounts.rate_model.to_account_info(),
            ctx.accounts.vault.to_account_info(),
            ctx.accounts.claim_account.to_account_info(),
            ctx.accounts.liquidity.to_account_info(),
            ctx.accounts.liquidity_program.to_account_info(),
            ctx.accounts.rewards_rate_model.to_account_info(),
            ctx.accounts.token_program.to_account_info(),
            ctx.accounts.associated_token_program.to_account_info(),
            ctx.accounts.system_program.to_account_info(),
        ], 
        signer_seeds
    ).map_err(|_|SolanaLendingError::CpiToJupiterLendingProgramFailed)?;

    // get token balance after withdraw token from Jupiter
    ctx.accounts.bank_smart_wallet_token_ata.reload()
        .map_err(|_|SolanaLendingError::FailedToGetBalance)?;
    let token_balance_after = &ctx.accounts.bank_smart_wallet_token_ata.amount;
    let received_amount = token_balance_after.checked_sub(token_balance_before)
        .ok_or(SolanaLendingError::Overflow)?;
    
    // check withdraw amount
    if received_amount < withdraw_amount {
        return Err(SolanaLendingError::InsufficientWithdrawAmount.into());
    }
    
    // calculate profit 
    let profit = if received_amount < position_info.total_deposited {
        0
    } else {
        received_amount
            .checked_sub(position_info.total_deposited)
            .ok_or(SolanaLendingError::Overflow)?
    };

    // calculate and transfer performance fee
    let performance_fee_percent = if smart_wallet.agent != user.key() {
        fee_config.pro_earn_performance_fee_percent
    } else {
        fee_config.simple_earn_performance_fee_percent
    };

    if let Some(ref bounds) = limits {
        let bounded_fee = profit.checked_mul(performance_fee_percent).and_then(|v| v.checked_div(10000)).ok_or(SolanaLendingError::Overflow)?;
        bounds.check_received(received_amount, bounded_fee)?;
    }

    let mut performance_fee = 0;        
    if performance_fee_percent != 0 {
        performance_fee = profit
        .checked_mul(performance_fee_percent.into())
        .and_then(|v| v.checked_div(10000))
        .ok_or(SolanaLendingError::Overflow)?;

        position_info.performance_fee_paid = position_info.performance_fee_paid
        .checked_add(performance_fee)
        .ok_or(SolanaLendingError::Overflow)?;
        // transfer performance fee
        token_transfer_with_signer(
            ctx.accounts.bank_smart_wallet_token_ata.to_account_info(), 
            bank_smart_wallet.to_account_info(), 
            ctx.accounts.fee_wallet_token_ata.to_account_info(), 
            &ctx.accounts.token_program, 
            signer_seeds, 
            performance_fee
        ).map_err(|_|SolanaLendingError::CpiToJupiterLendingProgramFailed)?;
    }
     
    // deposit 
    let deposit_amount = received_amount
        .checked_sub(performance_fee)
        .and_then(|v| v.checked_sub(withdraw_amount))
        .ok_or(SolanaLendingError::Overflow)?;

    if deposit_amount > 0 {
        let mut deposit_instruction_data = get_deposit_discriminator();
        deposit_instruction_data.extend_from_slice(&deposit_amount.to_le_bytes());

        let deposit_account_metas = vec![
            // signer (mutable, signer)
            AccountMeta::new(bank_smart_wallet.key(), true),
            // depositor_token_account (mutable)
            AccountMeta::new(ctx.accounts.bank_smart_wallet_token_ata.key(), false),
            // recipient_token_account (mutable) 
            AccountMeta::new(ctx.accounts.bank_smart_wallet_ftoken_ata.key(), false),
            // mint (readonly) - underlying token mint
            AccountMeta::new_readonly(ctx.accounts.token_mint.key(), false),
            // lending_admin (readonly)
            AccountMeta::new_readonly(ctx.accounts.lending_admin.key(), false),
            // lending (mutable)
            AccountMeta::new(ctx.accounts.lending.key(), false),
            // f_token_mint (mutable)
            AccountMeta::new(ctx.accounts.ftoken_mint.key(), false),
            // supply_token_reserves_liquidity (mutable)
            AccountMeta::new(ctx.accounts.supply_token_reserves_liquidity.key(), false),
            // lending_supply_position_on_liquidity (mutable)
            AccountMeta::new(ctx.accounts.lending_supply_position_on_liquidity.key(), false),
            // rate_model (readonly)
            AccountMeta::new_readonly(ctx.accounts.rate_model.key(), false),
            // vault (mutable)
            AccountMeta::new(ctx.accounts.vault.key(), false),
            // liquidity (mutable)
            AccountMeta::new(ctx.accounts.liquidity.key(), false),
            // liquidity_program (mutable)
            AccountMeta::new(ctx.accounts.liquidity_program.key(), false),
            // rewards_rate_model (readonly)
            AccountMeta::new_readonly(ctx.accounts.rewards_rate_model.key(), false),
            // token_program
            AccountMeta::new_readonly(ctx.accounts.token_program.key(), false),
            // associated_token_program
            AccountMeta::new_readonly(ctx.accounts.associated_token_program.key(), false),
            // system_program
            AccountMeta::new_readonly(ctx.accounts.system_program.key(), false),
        ];

        let deposit_instruction = Instruction {
            program_id : jupiter_lending_program.key(),
            accounts : deposit_account_metas,
            data : deposit_instruction_data,
        };

        invoke_signed(
            &deposit_instruction, 
            &[
                ctx.accounts.bank_smart_wallet.to_account_info(),
                ctx.accounts.bank_smart_wallet_token_ata.to_account_info(),
                ctx.accounts.bank_smart_wallet_ftoken_ata.to_account_info(),
                ctx.accounts.token_mint.to_account_info(),
                ctx.accounts.lending_admin.to_account_info(),
                ctx.accounts.lending.to_account_info(),
                ctx.accounts.ftoken_mint.to_account_info(),
                ctx.accounts.supply_token_reserves_liquidity.to_account_info(),
                ctx.accounts.lending_supply_position_on_liquidity.to_account_info(),
                ctx.accounts.rate_model.to_account_info(),
                ctx.accounts.vault.to_account_info(),
                ctx.accounts.liquidity.to_account_info(),
                ctx.accounts.liquidity_program.to_account_info(),
                ctx.accounts.rewards_rate_model.to_account_info(),
                ctx.accounts.token_program.to_account_info(),
                ctx.accounts.associated_token_program.to_account_info(),
                ctx.accounts.system_program.to_account_info(),
            ], 
            signer_seeds
        ).map_err(|_|SolanaLendingError::CpiToJupiterLendingProgramFailed)?;
        position_info.total_deposited = deposit_amount;
    } else {
        position_info.protocol = Pubkey::default();
        position_info.total_deposited = 0;
    }
    msg!("Deposit_amount: {}", deposit_amount);
    Ok(())
}