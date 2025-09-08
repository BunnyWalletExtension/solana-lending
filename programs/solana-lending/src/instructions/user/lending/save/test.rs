use crate::constants::*;
use crate::error::ErrorCode;
use crate::state::*;
use anchor_lang::prelude::*;
use anchor_lang::system_program;
use anchor_spl::token::Transfer;
use anchor_spl::{
    associated_token::AssociatedToken, 
    token::Token, 
    token_interface::{Mint,TokenAccount}
};
use anchor_spl::{token};

#[derive(Accounts)]
pub struct InitVault<'info> {
    #[account(
        init,
        payer = admin,
        space = 8 + VaultConfig::INIT_SPACE,
        seeds = [VAULT_CONFIG],
        bump
    )]
    pub vault_config: Account<'info, VaultConfig>,
    
    #[account(
        seeds = [ADMIN_SEED],
        bump = admin_account.bump,
        has_one = admin,
        constraint = admin_account.is_initialized @ ErrorCode::NotInitialized
    )]
    pub admin_account: Account<'info, AdminAccount>,
    
    #[account(mut)]
    pub admin: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Stake<'info> {
    #[account(
        init_if_needed,
        payer = user,
        space = 8 + VaultAccount::INIT_SPACE,
        seeds = [b"vault", user.key().as_ref()],
        bump
    )]
    pub vault_account: Account<'info, VaultAccount>,

    #[account(
        mut,
        seeds = [VAULT_CONFIG],
        bump = vault_config.bump,
        constraint = vault_config.is_initialized @ ErrorCode::VaultNotInitialized
    )]
    pub vault_config: Account<'info, VaultConfig>,

    /// CHECK: Vault để nhận lamport
    #[account(
        mut, 
        seeds = [VAULT_SEED],
        bump
    )]
    pub vault: AccountInfo<'info>,

    #[account(mut)]
    pub user: Signer<'info>,
    pub system_program: Program<'info, System>
}
#[derive(Accounts)] 
pub struct Withdraw<'info> {
    pub usdc_mint: Account<'info, Mint>,

    #[account(
        init_if_needed,
        payer = user,
        associated_token::mint = usdc_mint,
        associated_token::authority = user,
    )]
    pub usdc_user_ata: Account<'info, TokenAccount>,

    #[account(
        init_if_needed,
        payer = user,
        associated_token::mint = usdc_mint,
        associated_token::authority = vault,
    )]
    pub usdc_vault_ata: Account<'info, TokenAccount>,

    #[account(
        mut, 
        seeds= [b"vault", user.key().as_ref()],
        bump
    )]
    pub vault_account: Account<'info, VaultAccount>,

    #[account(
        mut,
        seeds = [VAULT_CONFIG],
        bump = vault_config.bump,
        constraint = vault_config.is_initialized @ ErrorCode::VaultNotInitialized
    )]
    pub vault_config: Account<'info, VaultConfig>,

    /// CHECK: Vault để chuyển lamport
    #[account(
        mut, 
        seeds = [VAULT_SEED],
        bump
    )]
    pub vault: AccountInfo<'info>,
    #[account(mut)]
    pub user: Signer<'info>,
    pub system_program: Program<'info, System>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub token_program: Program<'info, Token>,
}

pub fn init_vault(ctx: Context<InitVault>) -> Result<()> {
    let vault_config = &mut ctx.accounts.vault_config;
    vault_config.total_deposit = 0;
    vault_config.total_users = 0;
    vault_config.bump = ctx.bumps.vault_config;
    vault_config.is_initialized = true;
    msg!(
        "Vault initialized with total deposit: {}",
        vault_config.total_deposit
    );
    Ok(())
}

pub fn stake(ctx: Context<Stake>, amount: u64) -> Result<()> {
    require!(amount > 0, ErrorCode::InvalidAmount);
    msg!("Deposit {} lamports", amount);
    let is_new_user = ctx.accounts.vault_account.total_deposited == 0;
    system_program::transfer(
        CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            system_program::Transfer {
                from: ctx.accounts.user.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
            },
        ),
        amount,
    )?;
    let vault_account: &mut Account<'_, VaultAccount> = &mut ctx.accounts.vault_account;
    vault_account.total_deposited = vault_account.total_deposited.checked_add(amount).unwrap();

    let vault_config: &mut Account<'_, VaultConfig> = &mut ctx.accounts.vault_config;
    vault_config.total_deposit = vault_config.total_deposit.checked_add(amount).unwrap();

    if is_new_user {
        vault_config.total_users = vault_config.total_users.checked_add(1).unwrap();
    }
    msg!("Total deposit {} lamports", vault_account.total_deposited);
    Ok(())
}

pub fn withdraw(ctx: Context<Withdraw>, amount: u64) -> Result<()> {
    let vault_account: &mut Account<'_, VaultAccount> = &mut ctx.accounts.vault_account;

    require!(
        amount <= vault_account.total_deposited,
        ErrorCode::InsufficientBalance
    );

    let bump: u8 = ctx.bumps.vault;
    let seeds: &[&[u8]; 2] = &[VAULT_SEED, &[bump]];
    let total_deposited = ctx.accounts.vault_config.total_deposit;

    system_program::transfer(
        CpiContext::new(
            ctx.accounts.system_program.to_account_info(),
            system_program::Transfer {
                from: ctx.accounts.vault.to_account_info(),
                to: ctx.accounts.user.to_account_info(),
            },
        )
        .with_signer(&[seeds]),
        amount,
    )?;

    if ctx.accounts.usdc_mint.key().to_bytes() == USDC {
        let withdraw_amount = ctx
            .accounts
            .usdc_vault_ata
            .amount
            .checked_mul(vault_account.total_deposited)
            .ok_or(ErrorCode::MathOverFlow)?
            .checked_div(total_deposited)
            .ok_or(ErrorCode::DivisionByZero)?;
        if withdraw_amount > 0 {
            token::transfer(
                CpiContext::new(
                    ctx.accounts.token_program.to_account_info(),
                    Transfer {
                        from: ctx.accounts.usdc_vault_ata.to_account_info(),
                        to: ctx.accounts.usdc_user_ata.to_account_info(),
                        authority: ctx.accounts.vault.to_account_info(),
                    },
                )
                .with_signer(&[seeds]),
                withdraw_amount,
            )?;
        };
    }

    vault_account.total_deposited = vault_account.total_deposited.checked_sub(amount).unwrap();

    let vault_config: &mut Account<'_, VaultConfig> = &mut ctx.accounts.vault_config;
    vault_config.total_deposit = vault_config.total_deposit.checked_add(amount).unwrap();

    if vault_account.total_deposited == 0 {
        vault_config.total_users = vault_config.total_users.checked_sub(1).unwrap();
    }

    msg!(
        "Withdraw successful! Remaining balance: {}",
        vault_account.total_deposited
    );
    Ok(())
}