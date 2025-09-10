### 1. initSmartWallet() : Hàm giúp người dùng khởi tạo Smart Wallet, giúp tự động sinh lời và thực hiện các transaction. 
SmartWallet lưu trữ các thông tin :
authority Pubkey : địa chỉ của user sở hữu SmartWallet.
agent  Pubkey : agent quản lý việc lending của người dùng, mặc định là người dùng khi mới khởi tạo.
### 2. switchAgent() : Hàm giúp người dùng đổi agent để quản lý việc lending của người dùng, nếu agent đang là user thì đổi sang bot và ngược lại.
### 3. deposit(tokenMint : PublicKey, depositAmount : BN) : Hàm để deposit tài sản của người dùng lên smart wallet để thực hiện tx.
### 4. executeInstruction: (ix : TransactionInstruction) : Hàm để đẩy các hành động khác lên tx cho SmartWallet ký giao dịch.
### 5. userDepositToJupiter(tokenMint : PublicKey) : Hàm để 
