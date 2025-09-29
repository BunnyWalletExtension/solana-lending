pub mod deposit_to_smart_wallet;
pub mod init_smart_wallet;
pub mod execute_instruction;
pub mod lending;
pub mod request_switch_agent;

pub use deposit_to_smart_wallet::*;
pub use init_smart_wallet::*;
pub use execute_instruction::*;
pub use lending::*;
pub use request_switch_agent::*;
