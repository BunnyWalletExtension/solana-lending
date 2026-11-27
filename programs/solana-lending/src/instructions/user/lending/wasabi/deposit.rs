use anchor_lang::{
    prelude::*, 
    solana_program::{instruction::Instruction, program::invoke_signed}, 
    system_program
};
use anchor_spl::{
    associated_token::AssociatedToken, token::{Token}, token_2022::Token2022, token_interface::{Mint,TokenAccount}
};
use crate::{
    constants::{ALLOWED_TOKEN_SEED, BANK_SMART_WALLET_SEED, CONFIG_SEED, POSITION_INFO_SEED, SMART_WALLET_SEED, WASABI_LENDING_PROGRAM, WASABI_LEND_SEED}, 
    errors::SolanaLendingError, 
    states::{AllowedToken, Config, PositionInfo, SmartWallet}
};

#[derive(Accounts)]
pub struct DepositToWasabi<'info> {
     #[account(
        seeds = [CONFIG_SEED],
        bump,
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
        associated_token::mint = stoken_mint,
        associated_token::token_program = token2022_program,
        associated_token::authority = bank_smart_wallet,
    )]
    pub bank_smart_wallet_stoken_ata: Box<InterfaceAccount<'info, TokenAccount>>,
    ///CHECK:
    #[account(
        seeds = [WASABI_LEND_SEED, ALLOWED_TOKEN_SEED, token_mint.key().as_ref()],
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
    pub position_info : Box<Account<'info, PositionInfo>>,
    
    ///CHECK:
    #[account(mut)]
    pub lp_vault: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub vault: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub global_settings: AccountInfo<'info>,
    ///CHECK:
    #[account(mut)]
    pub event_authority : AccountInfo<'info>,
    // Target lending program
    ///CHECK:
    pub wasabi_lending_program: UncheckedAccount<'info>,

    ///CHECK:
    pub user : AccountInfo<'info>,

    #[account(mut)]
    pub agent: Signer<'info>,

    #[account(mut)]
    pub stoken_mint: Box<InterfaceAccount<'info, Mint>>,
    pub token_mint: Box<InterfaceAccount<'info, Mint>>,
    pub token_program: Program<'info, Token>,
    pub token2022_program: Program<'info, Token2022>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

fn get_deposit_discriminator() -> Vec<u8> {
    // discriminator = sha256("global:deposit")[0..8]
    vec![242, 35, 198, 137, 82, 225, 242, 182]
}

pub fn deposit(
    ctx : Context<DepositToWasabi>, 
    deposit_amount : u64
) -> Result<()> {
    let config = &ctx.accounts.config;
    let smart_wallet = &ctx.accounts.smart_wallet;
    let bank_smart_wallet = &ctx.accounts.bank_smart_wallet;
    let agent = &ctx.accounts.agent;
    let allowed_token = &ctx.accounts.allowed_token;
    let position_info = &mut ctx.accounts.position_info;

    if position_info.protocol != Pubkey::default() && position_info.protocol != WASABI_LENDING_PROGRAM {
        return Err(SolanaLendingError::TokenAlreadyDepositToAnotherProtocol.into());
    }

    if smart_wallet.agent != agent.key() {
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
        // singer
        AccountMeta::new(bank_smart_wallet.key(), true),
        AccountMeta::new(ctx.accounts.bank_smart_wallet_token_ata.key(), false),
        AccountMeta::new(ctx.accounts.bank_smart_wallet_stoken_ata.key(), false),
        AccountMeta::new(ctx.accounts.lp_vault.key(), false),
        AccountMeta::new(ctx.accounts.vault.key(), false),
        AccountMeta::new_readonly(ctx.accounts.token_mint.key(), false),
        AccountMeta::new(ctx.accounts.stoken_mint.key(), false),
        AccountMeta::new_readonly(ctx.accounts.global_settings.key(), false),
        AccountMeta::new_readonly(ctx.accounts.token_program.key(), false),
        AccountMeta::new_readonly(ctx.accounts.token2022_program.key(), false),
        AccountMeta::new_readonly(ctx.accounts.event_authority.key(), false),
        AccountMeta::new_readonly(ctx.accounts.wasabi_lending_program.key(), false),
    ];

    let deposit_instruction = Instruction {
        program_id: WASABI_LENDING_PROGRAM,
        accounts: deposit_account_metas,
        data: deposit_instruction_data,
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
            bank_smart_wallet.to_account_info(),
            ctx.accounts.bank_smart_wallet_token_ata.to_account_info(),
            ctx.accounts.bank_smart_wallet_stoken_ata.to_account_info(),
            ctx.accounts.lp_vault.to_account_info(),
            ctx.accounts.vault.to_account_info(),
            ctx.accounts.token_mint.to_account_info(),
            ctx.accounts.stoken_mint.to_account_info(),
            ctx.accounts.global_settings.to_account_info(),
            ctx.accounts.token_program.to_account_info(),
            ctx.accounts.token2022_program.to_account_info(),
            ctx.accounts.event_authority.to_account_info(),
            ctx.accounts.wasabi_lending_program.to_account_info(),
        ], 
        signer_seeds
    ).map_err(|_| SolanaLendingError::CpiToWasabiLendingProgramFailed)?;

    position_info.protocol = WASABI_LENDING_PROGRAM;
    position_info.total_deposited += deposit_amount;
    Ok(())
}