use anchor_lang::prelude::*;

#[account]
pub struct PositionInfo {
    pub lending_protocol : String,
    pub deposited_lending: f64,
    pub deposited: u64,
}