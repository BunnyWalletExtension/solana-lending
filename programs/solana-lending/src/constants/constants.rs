use anchor_lang::prelude::*;

#[constant]
pub const CONFIG_SEED: &[u8] = b"CONFIG";
pub const POSITION_INFO_SEED: &[u8] = b"POSITION_INFO";
pub const SMART_WALLET_SEED: &[u8] = b"SMART_WALLET";
pub const BANK_SMART_WALLET_SEED: &[u8] = b"BANK_SMART_WALLET";
pub const ALLOWED_TOKEN_SEED : &[u8] = b"ALLOWED_TOKEN";

pub const JUPITER_LENDING_PROGRAM : Pubkey = pubkey!("7tjE28izRUjzmxC1QNXnNwcc4N82CNYCexf3k8mw67s3");
pub const JUPITER_LIQUIDITY_PROGRAM : Pubkey = pubkey!("5uDkCoM96pwGYhAUucvCzLfm5UcjVRuxz6gH81RnRBmL");