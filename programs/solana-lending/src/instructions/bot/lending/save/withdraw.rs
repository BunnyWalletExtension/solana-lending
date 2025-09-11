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
    constants::{ALLOWED_TOKEN_SEED, BANK_SMART_WALLET_SEED, CONFIG_SEED, FEE_CONFIG_SEED, POSITION_INFO_SEED, SAVE_LENDING_PROGRAM, SAVE_LEND_SEED, SMART_WALLET_SEED}, 
    errors::SolanaLendingError, 
    instructions::{SaveFeeConfig}, 
    states::{AllowedToken, Config, PositionInfo, SmartWallet}, 
    utils::token_transfer_with_signer
};
#[derive(Accounts)]
pub struct BotWithdrawFromSave<'info> {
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
        associated_token::mint = ctoken_mint,
        associated_token::authority = bank_smart_wallet,
    )]
    pub bank_smart_wallet_ctoken_ata: Box<InterfaceAccount<'info, TokenAccount>>,

    #[account(
       seeds = [SAVE_LEND_SEED, FEE_CONFIG_SEED],
       bump
    )]
    pub fee_config: Account<'info, SaveFeeConfig>, 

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
        seeds = [ALLOWED_TOKEN_SEED, token_mint.key().as_ref()],
        bump,
    )]
    pub allowed_token : AccountInfo<'info>,

    #[account(
        mut,
        seeds = [POSITION_INFO_SEED, user.key().as_ref(), token_mint.key().as_ref()],
        bump
    )]
    pub position_info: Box<Account<'info, PositionInfo>>,

    // Save protocol accounts
    ///CHECK:
    #[account(mut)]
    pub reserve_account: AccountInfo<'info>,
    ///CHECK:
    pub save_lending_program: UncheckedAccount<'info>,
    ///CHECK:
    #[account(mut)]
    pub save_vault_token_ata: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub lending_market_account: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub derived_lending_market_authority: AccountInfo<'info>,

    #[account(mut)]
    pub bot: Signer<'info>,

    ///CHECK:
    #[account(mut)]
    pub user: AccountInfo<'info>,
    
    #[account(mut)]
    pub ctoken_mint: InterfaceAccount<'info, Mint>,
    pub token_mint: InterfaceAccount<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

fn get_withdraw_discriminator() -> Vec<u8> {
    vec![5]
}

pub fn withdraw (
    ctx : Context<BotWithdrawFromSave>,
) -> Result<()> {

    let fee_config = &ctx.accounts.fee_config;
    let smart_wallet = &ctx.accounts.smart_wallet;
    let bank_smart_wallet = &ctx.accounts.bank_smart_wallet;
    let bot = &ctx.accounts.bot;
    let save_lending_program = &ctx.accounts.save_lending_program;
    let allowed_token = &ctx.accounts.allowed_token;
    let position_info = &mut ctx.accounts.position_info;

    // get token balance before withdraw token from Jupiter
    let token_balance_before = ctx.accounts.bank_smart_wallet_token_ata.amount;
    let ctoken_balance_before = ctx.accounts.bank_smart_wallet_ctoken_ata.amount;

    if smart_wallet.agent != bot.key() {
        return Err(SolanaLendingError::UnauthorizedAgent.into());
    }

    let allowed_token_data = AllowedToken::try_deserialize(
        &mut &allowed_token.data.borrow()[..]
    )?;

    if allowed_token_data.is_locked {
        return Err(SolanaLendingError::TokenAlreadyLocked.into());
    }

    if save_lending_program.key() != SAVE_LENDING_PROGRAM {
        return Err(SolanaLendingError::InvalidProgram.into());
    }
    // withdraw 
    let mut instruction_data = get_withdraw_discriminator();
    instruction_data.extend_from_slice(&ctoken_balance_before.to_le_bytes());

    let account_metas = vec![
        AccountMeta::new(ctx.accounts.bank_smart_wallet_ctoken_ata.key(), false),
        AccountMeta::new(ctx.accounts.bank_smart_wallet_token_ata.key(), false),
        AccountMeta::new(ctx.accounts.reserve_account.key(), false),
        AccountMeta::new(ctx.accounts.ctoken_mint.key(), false),
        AccountMeta::new(ctx.accounts.save_vault_token_ata.key(), false),
        AccountMeta::new(ctx.accounts.lending_market_account.key(), false),
        AccountMeta::new_readonly(ctx.accounts.derived_lending_market_authority.key(), false),
        // signer
        AccountMeta::new(ctx.accounts.bank_smart_wallet.key(), true),
        // token_program
        AccountMeta::new_readonly(ctx.accounts.token_program.key(), false),
    ];

     let instruction = Instruction {
        program_id : save_lending_program.key(),
        accounts : account_metas,
        data : instruction_data,
    };

    let authority = ctx.accounts.user.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        BANK_SMART_WALLET_SEED,
        authority.as_ref(),
        &[ctx.accounts.smart_wallet.bump],
    ]];

    invoke_signed(
        &instruction, 
        &[
            ctx.accounts.bank_smart_wallet_ctoken_ata.to_account_info(),
            ctx.accounts.bank_smart_wallet_token_ata.to_account_info(),
            ctx.accounts.reserve_account.to_account_info(),
            ctx.accounts.ctoken_mint.to_account_info(),
            ctx.accounts.save_vault_token_ata.to_account_info(),
            ctx.accounts.lending_market_account.to_account_info(),
            ctx.accounts.derived_lending_market_authority.to_account_info(),
            ctx.accounts.bank_smart_wallet.to_account_info(),
            ctx.accounts.token_program.to_account_info(),
        ], 
        signer_seeds
    ).map_err(|_|SolanaLendingError::CpiToSaveLendingProgramFailed)?;

     // get token balance after withdraw token from Save
    ctx.accounts.bank_smart_wallet_token_ata.reload()
        .map_err(|_|SolanaLendingError::FailedToGetBalance)?;
    let token_balance_after = &ctx.accounts.bank_smart_wallet_token_ata.amount;
    let received_amount = token_balance_after.checked_sub(token_balance_before)
        .ok_or(SolanaLendingError::Overflow)?;

    // calculate profit 
    let profit = if received_amount < position_info.total_deposited {
        0
    } else {
        received_amount
            .checked_sub(position_info.total_deposited)
            .ok_or(SolanaLendingError::Overflow)?
    };

    // calculate and transfer performance fee
    if fee_config.simple_earn_performance_fee_percent != 0 {
        let performance_fee = profit
        .checked_mul(fee_config.simple_earn_performance_fee_percent.into())
        .and_then(|v| v.checked_div(100))
        .ok_or(SolanaLendingError::Overflow)?;

        position_info.performance_fee_paid  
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
        ).map_err(|_|SolanaLendingError::CpiToSaveLendingProgramFailed)?;
    }
    position_info.withdrawn = 0;
    position_info.total_deposited = 0;

    Ok(())
}