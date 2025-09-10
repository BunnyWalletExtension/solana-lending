# SolanaLend Functions
## Bot Functions 

## User Functions

### 1. `initSmartWallet()`
Khởi tạo một **Smart Wallet** cho người dùng.  
Smart Wallet sẽ tự động hỗ trợ sinh lời và quản lý các transaction.  

**Lưu trữ thông tin:**
- `authority: Pubkey` → địa chỉ của user sở hữu SmartWallet.  
- `agent: Pubkey` → agent quản lý việc lending của người dùng (mặc định = chính user khi khởi tạo).  

---

### 2. `switchAgent()`
Thay đổi **agent** quản lý SmartWallet.  
- Nếu agent hiện tại là **user**, thì chuyển sang **bot**.  
- Nếu agent hiện tại là **bot**, thì chuyển lại thành **user**.  

---

### 3. `deposit(tokenMint: PublicKey, depositAmount: BN)`
Người dùng gửi tài sản vào SmartWallet để tham gia vào các giao dịch lending/yield.  

**Parameters:**
- `tokenMint: PublicKey` → địa chỉ mint của token.  
- `depositAmount: BN` → số lượng token muốn deposit.  

---

### 4. `executeInstruction(ix: TransactionInstruction)`
Đẩy thêm các instruction khác vào transaction, cho phép SmartWallet ký thay người dùng.  

**Parameters:**
- `ix: TransactionInstruction` → instruction cần thực thi.  

---

### 5. `userDepositToJupiter(tokenMint: PublicKey)`
Cho phép người dùng gửi tài sản từ SmartWallet vào **Jupiter**.  

**Parameters:**
- `tokenMint: PublicKey` → địa chỉ mint của token cần gửi. (Hiện chỉ support USDC)

---

### 6. `userWithdrawFromJupiter(tokenMint: PublicKey)`
Cho phép người dùng rút tài sản khỏi **Jupiter** về SmartWallet.

**Parameters:**
- `tokenMint: PublicKey` → địa chỉ mint của token cần rút.

---

### 7. `userDepositToSave(tokenMint: PublicKey)`
Cho phép người dùng gửi tài sản từ SmartWallet vào **Save**. 

**Parameters:**
- `tokenMint: PublicKey` → địa chỉ mint của token cần gửi. (Hiện chỉ support wSOL)

---

### 8. `userWithdrawFromSave(tokenMint: PublicKey)`
Cho phép người dùng rút tài sản khỏi **Save** về SmartWallet.

**Parameters:**
- `tokenMint: PublicKey` → địa chỉ mint của token cần rút.

---
