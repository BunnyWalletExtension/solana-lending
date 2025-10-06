use anchor_lang::{
    prelude::{borsh::de, *}, solana_program::{instruction::Instruction, program::invoke_signed}, system_program
};
use anchor_spl::{
    associated_token::AssociatedToken, 
    token::Token, 
    token_interface::{Mint,TokenAccount}
};
use crate::{
    constants::{ALLOWED_TOKEN_SEED, BANK_SMART_WALLET_SEED, CONFIG_SEED, JUPITER_LENDING_PROGRAM, JUPITER_LEND_SEED, POSITION_INFO_SEED, SMART_WALLET_SEED}, 
    errors::SolanaLendingError, 
    states::{AllowedToken, Config, PositionInfo, SmartWallet}
};

#[derive(Accounts)]
pub struct DepositToJupiter<'info> {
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
        associated_token::mint = ftoken_mint,
        associated_token::authority = bank_smart_wallet,
    )]
    pub bank_smart_wallet_ftoken_ata: Box<InterfaceAccount<'info, TokenAccount>>,
    ///CHECK:
    #[account(
        seeds = [JUPITER_LEND_SEED ,ALLOWED_TOKEN_SEED, token_mint.key().as_ref()],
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
    pub ftoken_mint: InterfaceAccount<'info, Mint>,
    pub token_mint: InterfaceAccount<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

fn get_deposit_discriminator() -> Vec<u8> {
    // discriminator = sha256("global:deposit")[0..8]
    vec![242, 35, 198, 137, 82, 225, 242, 182]
}

pub fn deposit (
    ctx : Context<DepositToJupiter>,
    deposit_amount : u64
) -> Result<()> {
    let config = &ctx.accounts.config;
    let smart_wallet = &ctx.accounts.smart_wallet;
    let bank_smart_wallet = &ctx.accounts.bank_smart_wallet;
    let agent = &ctx.accounts.agent;
    let jupiter_lending_program = &ctx.accounts.jupiter_lending_program;
    let allowed_token = &ctx.accounts.allowed_token;
    let position_info = &mut ctx.accounts.position_info;

    if position_info.protocol != Pubkey::default() && position_info.protocol != JUPITER_LENDING_PROGRAM {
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

    if jupiter_lending_program.key() != JUPITER_LENDING_PROGRAM {
        return Err(SolanaLendingError::InvalidProgram.into());
    }
    // deposit 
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

    let authority = ctx.accounts.user.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        BANK_SMART_WALLET_SEED,
        authority.as_ref(),
        &[ctx.accounts.smart_wallet.bump],
    ]];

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

    position_info.protocol = JUPITER_LENDING_PROGRAM;
    position_info.total_deposited += deposit_amount; 
    Ok(())
}