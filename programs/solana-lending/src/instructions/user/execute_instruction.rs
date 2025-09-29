use anchor_lang::{
    prelude::*, 
    solana_program::{
        instruction::Instruction, 
        program::invoke_signed
    },
};


use crate::{
    constants::{BANK_SMART_WALLET_SEED, SMART_WALLET_SEED}, 
    errors::SolanaLendingError, 
    states::{InstructionAccountMeta, SmartWallet}
};

#[derive(Accounts)]
pub struct ExecuteInstruction<'info> {
   #[account(
        seeds = [SMART_WALLET_SEED, user.key().as_ref()],
        bump
    )]
    pub smart_wallet: Box<Account<'info, SmartWallet>>,

    #[account(mut)]
    pub user: Signer<'info>,
}

pub fn execute_instruction(
    ctx: Context<ExecuteInstruction>,
    program_id: Pubkey,
    accounts: Vec<InstructionAccountMeta>,
    data: Vec<u8>,
) -> Result<()> {
    let smart_wallet = &ctx.accounts.smart_wallet;
    let user_key = &ctx.accounts.user.key();
    
    // Ensure the user is the authority of the smart wallet
    if smart_wallet.authority != user_key.clone() {
        return Err(SolanaLendingError::Unauthorized.into());
    }

    // Invoke the instruction with the bank smart wallet as the signer
   let account_metas: Vec<AccountMeta> = accounts
        .iter()
        .map(|a| {
            if a.is_signer {
                AccountMeta::new(a.pubkey, true)
            } else if a.is_writable {
                AccountMeta::new(a.pubkey, false)
            } else {
                AccountMeta::new_readonly(a.pubkey, false)
            }
        })
        .collect();

    let ix = Instruction {
        program_id,
        accounts: account_metas,
        data,
    };

    let authority = ctx.accounts.user.key();
    let signer_seeds: &[&[&[u8]]] = &[&[
        BANK_SMART_WALLET_SEED,
        authority.as_ref(),
        &[ctx.accounts.smart_wallet.bump],
    ]];

    invoke_signed(&ix, ctx.remaining_accounts, signer_seeds)?;
    
    Ok(())
}