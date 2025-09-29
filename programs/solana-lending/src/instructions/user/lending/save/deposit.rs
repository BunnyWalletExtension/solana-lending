use anchor_lang::{
    prelude::*, 
    solana_program::{instruction::Instruction, program::invoke_signed}, 
    system_program
};
use anchor_spl::{
    associated_token::AssociatedToken, 
    token::Token, 
    token_interface::{Mint,TokenAccount}
};
use crate::{
    constants::{ALLOWED_TOKEN_SEED, BANK_SMART_WALLET_SEED, CONFIG_SEED, POSITION_INFO_SEED, SAVE_LENDING_PROGRAM, SAVE_LEND_SEED, SMART_WALLET_SEED}, 
    errors::SolanaLendingError, 
    states::{AllowedToken, Config, PositionInfo, SmartWallet}
};
#[derive(Accounts)]
pub struct DepositToSave <'info> {
    #[account(
        seeds = [CONFIG_SEED],
        bump,
    )]
    pub config: Account<'info, Config>,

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

    ///CHECK:
    #[account(
        seeds = [SAVE_LEND_SEED, ALLOWED_TOKEN_SEED, token_mint.key().as_ref()],
        bump,
    )]
    pub allowed_token : AccountInfo<'info>,

    #[account(
        init_if_needed,
        payer = agent,
        space = 8 + std::mem::size_of::<PositionInfo>(),
        seeds = [POSITION_INFO_SEED, user.key().as_ref(), token_mint.key().as_ref()],
        bump
    )]
    pub position_info: Box<Account<'info, PositionInfo>>,

    // Save protocol accounts 
    ///CHECK:
    #[account(mut)]
    pub reserve_account: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub save_vault_token_ata: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub lending_market_account: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub derived_lending_market_authority: AccountInfo<'info>,

    // Target lending program
    ///CHECK:
    pub save_lending_program: UncheckedAccount<'info>,

    ///CHECK:
    pub user : AccountInfo<'info>,

    #[account(mut)]
    pub agent: Signer<'info>,

    #[account(mut)]
    pub ctoken_mint: InterfaceAccount<'info, Mint>,
    pub token_mint: InterfaceAccount<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

fn get_deposit_discriminator() -> Vec<u8> {
    vec![4]
}

pub fn deposit(
    ctx : Context<DepositToSave>,
    deposit_amount : u64,
) -> Result<()> { 
    let config = &ctx.accounts.config;
    let smart_wallet = &ctx.accounts.smart_wallet;
    let agent = &ctx.accounts.agent;
    let save_lending_program = &ctx.accounts.save_lending_program;
    let allowed_token = &ctx.accounts.allowed_token;
    let position_info = &mut ctx.accounts.position_info;

    if position_info.protocol != Pubkey::default() && position_info.protocol != SAVE_LENDING_PROGRAM {
        return Err(SolanaLendingError::TokenAlreadyDepositToAnotherProtocol.into());
    }

    if smart_wallet.agent != agent.key() && config.bot_server != agent.key() {
        return Err(SolanaLendingError::UnauthorizedAgent.into());
    }

    if allowed_token.data_is_empty() {
        return Err(SolanaLendingError::UnAllowedToken.into());
    } 

    let allowed_token_data = AllowedToken::try_deserialize(
        &mut &allowed_token.data.borrow()[..]
    )?;

    if allowed_token_data.is_locked {
        return Err(SolanaLendingError::TokenAlreadyLocked.into());
    }

    // deposit
    let mut deposit_instruction_data = get_deposit_discriminator();
    deposit_instruction_data.extend_from_slice(&deposit_amount.to_le_bytes());

    let deposit_account_metas = vec![
        // user token ata (mutable)
        AccountMeta::new(ctx.accounts.bank_smart_wallet_token_ata.key(), false),
        AccountMeta::new(ctx.accounts.bank_smart_wallet_ctoken_ata.key(), false),
        AccountMeta::new(ctx.accounts.reserve_account.key(), false),
        AccountMeta::new(ctx.accounts.save_vault_token_ata.key(), false),
        AccountMeta::new(ctx.accounts.ctoken_mint.key(), false),
        AccountMeta::new_readonly(ctx.accounts.lending_market_account.key(), false),
        AccountMeta::new_readonly(ctx.accounts.derived_lending_market_authority.key(), false),
        // singer
        AccountMeta::new_readonly(ctx.accounts.bank_smart_wallet.key(), true),
        // token_program
        AccountMeta::new_readonly(ctx.accounts.token_program.key(), false),
    ];

    let deposit_instruction = Instruction {
        program_id : save_lending_program.key(),
        accounts : deposit_account_metas,
        data : deposit_instruction_data,
    };
    
    let authority = ctx.accounts.user.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        BANK_SMART_WALLET_SEED,
        authority.as_ref(),
        &[ctx.accounts.smart_wallet.bump],
    ]];

    invoke_signed(
        &deposit_instruction, 
        &[
            ctx.accounts.bank_smart_wallet_token_ata.to_account_info(),
            ctx.accounts.bank_smart_wallet_ctoken_ata.to_account_info(),
            ctx.accounts.reserve_account.to_account_info(),
            ctx.accounts.save_vault_token_ata.to_account_info(),
            ctx.accounts.ctoken_mint.to_account_info(),
            ctx.accounts.lending_market_account.to_account_info(),
            ctx.accounts.derived_lending_market_authority.to_account_info(),
            ctx.accounts.bank_smart_wallet.to_account_info(),
            ctx.accounts.token_program.to_account_info(),
        ], 
        signer_seeds
    ).map_err(|_|SolanaLendingError::CpiToSaveLendingProgramFailed)?;

    position_info.protocol = SAVE_LENDING_PROGRAM;
    position_info.total_deposited += deposit_amount;
    Ok(())
}