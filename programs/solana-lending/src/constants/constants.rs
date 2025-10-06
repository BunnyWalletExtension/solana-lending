use anchor_lang::prelude::*;

#[constant]
pub const CONFIG_SEED: &[u8] = b"CONFIG";
pub const POSITION_INFO_SEED: &[u8] = b"POSITION_INFO";
pub const SMART_WALLET_SEED: &[u8] = b"SMART_WALLET";
pub const BANK_SMART_WALLET_SEED: &[u8] = b"BANK_SMART_WALLET";
pub const ALLOWED_TOKEN_SEED : &[u8] = b"ALLOWED_TOKEN";
pub const FEE_CONFIG_SEED : &[u8] = b"FEE_CONFIG";
// Jupiter
pub const JUPITER_LEND_SEED : &[u8] = b"JUPITER_LEND";
pub const JUPITER_LENDING_PROGRAM : Pubkey = pubkey!("jup3YeL8QhtSx1e253b2FDvsMNC87fDrgQZivbrndc9");
// Save
pub const SAVE_LEND_SEED : &[u8] = b"SAVE_LEND";
pub const SAVE_LENDING_PROGRAM : Pubkey = pubkey!("So1endDq2YkqhipRh3WViPa8hdiSpxWy6z3Z6tMCpAo");
// Wasabi
pub const WASABI_LEND_SEED : &[u8] = b"WASABI_LEND";
pub const WASABI_LENDING_PROGRAM : Pubkey = pubkey!("spicyTHtbmarmUxwFSHYpA8G4uP2nRNq38RReMpoZ9c");