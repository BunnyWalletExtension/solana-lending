# Kiểm thử smart wallet với Surfpool

## Chạy toàn bộ quy trình

Yêu cầu: Node.js/npm, Rust, Solana CLI có `cargo build-sbf`, Anchor 0.31.1,
Surfpool, Python 3, rsync, curl và ripgrep.

```bash
cd /Users/mac/Desktop/Code/BunnyWalletExtension/solana-lending
npm run test:surfpool
```

Script tạo bản sao tạm, Program ID và ví thử nghiệm riêng, build sBPF v1, tạo
IDL từ mã Rust, deploy lên Surfpool local rồi chạy suite. Nếu RPC local tại
`http://127.0.0.1:18999` đã hoạt động, script sử dụng RPC đó; nếu chưa, script
khởi động Surfpool fork mainnet. Các giao dịch chỉ được gửi đến localhost.
Program ID, wallet và `Anchor.toml` của repo không bị thay đổi bởi script.

Kết quả nằm ở `reports/surfpool/results.json`, `console.log`, `build.log` và
`idl.json`. Khóa riêng chỉ nằm trong thư mục tạm được in ra khi bắt đầu.

Tùy chọn:

```bash
# Chỉ kiểm thử ví, cấu hình, phân quyền và kiểm tra đầu vào lending:
TEST_MAINNET_JUPITER=0 npm run test:surfpool

# Chọn cổng khác và giữ Surfpool do script khởi chạy sau khi test:
SURFPOOL_PORT=19099 SURFPOOL_KEEP_RUNNING=1 npm run test:surfpool
```

Script chỉ dừng tiến trình Surfpool do chính nó khởi chạy. Nó không dừng một
RPC đã có sẵn. Để chạy suite trực tiếp trên bản build local đã chuẩn bị:

```bash
SURFPOOL_RPC_URL=http://127.0.0.1:18999 \
ANCHOR_WALLET=/path/to/local-test-wallet.json \
IDL_PATH=/path/to/generated/solana_lending.json \
TEST_MAINNET_JUPITER=1 \
node scripts/surfpool-logic.mjs
```

Chỉ sử dụng lệnh trực tiếp với Program ID dành riêng cho suite: khi chạy lại,
suite xóa singleton Config của Program ID đó bằng cheatcode local.

## Phạm vi và fixtures

- Tạo cấu hình; kiểm tra quyền quản trị; cấu hình phí cho Jupiter, Save và
  Wasabi với các biên 0, 10000 và giá trị vượt 10000 basis points.
- Tạo smart wallet; thu phí chính xác; rollback khi thiếu phí; nạp toàn bộ
  số dư ATA theo ABI hiện tại; rút SPL token thông qua PDA signer.
- Kiểm tra CPI giữ nguyên quyền signer/writable, yêu cầu chuyển agent,
  xác nhận bằng bot đúng/sai, thu hồi quyền và quyền phục hồi của chủ ví.
- Kiểm tra bot chưa được ủy quyền bị từ chối ở nhánh nạp/rút của ba giao thức;
  kiểm tra token bị khóa và downstream program không hợp lệ.
- Với `TEST_MAINNET_JUPITER=1`, nạp 100 USDC, rút 50 USDC bằng chủ ví; sau
  ủy quyền, bot nạp 10 USDC và rút 5 USDC qua chương trình Jupiter fork thật.
- USDC đầu vào được tạo bằng `surfnet_setTokenAccount`, không phải tài sản
  trên mainnet. Một fixture `PositionInfo` tổng hợp phục vụ kiểm tra quyền.
- Nhánh phí khác 0 đặt cost basis của vị thế Jupiter từ 100 xuống 90 USDC
  bằng `surfnet_setAccount`, rồi so sánh phí thực chuyển với
  `performance_fee_paid`. Đây là fixture kế toán, không phải lợi nhuận thị
  trường hay số liệu APR.
- Suite chưa thực hiện vòng lending đầy đủ trên Save/Wasabi, không kiểm toán
  toàn bộ chương trình và không chứng minh sẵn sàng vận hành với tiền thật.

## Toolchain và deploy

Đã chạy với Surfpool 0.10.8, Solana CLI 3.1.9 / platform-tools v1.52,
Rust 1.89.0 và Anchor 0.31.1. Build mặc định sBPF v0 có chẩn đoán stack và
đã gây AccessViolation ở nhánh Jupiter trong thử nghiệm. Quy trình dùng
`cargo build-sbf --arch v1` và dừng nếu log có chẩn đoán stack nguy hiểm.

Các account lớn trong lending context được đặt trong Box. ABI instruction
và dữ liệu tài khoản không đổi, ngoại trừ sửa account discriminator của
WasabiFeeConfig về đúng loại và bổ sung mã lỗi InvalidFeePercent.

Script dành dung lượng 1500000 byte khi deploy mới và dùng
`--no-auto-extend` để tránh instruction auto-extend của Solana CLI mới mà
Surfpool 0.10.x chưa hỗ trợ. Đây là deploy qua giao dịch loader, không phải
cheatcode ghi binary.

Repo có Program ID công khai trong `declare_id!`/Anchor.toml, còn keypair
đi kèm trong `dist/program` có public key khác. Quy trình test luôn tạo ID
riêng, không dùng keypair đó và không tự cập nhật deployment Devnet.

Nguồn công cụ: [Surfpool cheatcodes](https://solana.com/docs/tools/surfpool/rpc/cheatcodes),
[Solana deployment](https://solana.com/docs/programs/deploying),
[sBPF dynamic stack frames](https://github.com/solana-foundation/solana-improvement-documents/blob/main/proposals/0166-dynamic-stack-frames.md).


## Multi-token Earn: Jupiter, Save, Wasabi

The wallet API supports USDC, USDT and wSOL for Jupiter/Save; Wasabi supports USDC and wSOL (no USDT vault found). Each token has a separate PositionInfo PDA; an occupied token cannot be deposited into another protocol until its position is cleared.

Wasabi shares use Token-2022 ATAs; redeem takes the actual share balance. Save refreshes its reserve before CPI. On Surfpool 0.10.8 the API clones current oracle account bytes from mainnet before Save builds, verifies byte equality and logs upstream slot/SHA-256 to `oracle-sync.jsonl`; it never edits prices or timestamps. This needs read access to mainnet RPC. `SURFPOOL_ORACLE_RPC` optionally selects that read endpoint.

Current multi-protocol test fork is RPC 19999 / WS 20000; original fork 18999 is preserved. Start the API from the prepared staging directory with:

```sh
SURFPOOL_RPC_URL=http://127.0.0.1:19999 node scripts/surfpool-wallet-api.mjs
```

The API defaults to port 18787; `SURFPOOL_API_PORT` overrides it. The extension uses 18787. Faucet adds 5 SOL, 1,000 USDC, 1,000 USDT and 1 wSOL (backed by local SOL + SyncNative).

Verification scripts: `discover-three.mjs`, `three-protocol-flow.mjs`, `test-multiasset-api.mjs`, `export-three-ui.mjs`, `verify-three-api-final.mjs`. Run discovery before direct CPI tests; direct tests use `/private/tmp/bunny-three-discovery.json`. API tests default to isolated API 18887 and RPC 19999; set `TEST_API=http://127.0.0.1:18787` for the UI API. These are disposable-fork scripts; do not run the Config-resetting regression suite alongside an active wallet API.

Validated: 8 token/protocol round trips (partial withdrawals and remainder redeposit), 26 API checks, 49 regressions and six actual extension UI transactions across three concurrent token positions. No public deployment. No bot rebalancing or full-exit/migration claim. Time travel can stale Save oracles; use a fresh fork for protocol round trips, and do not interpret these results as proof of future yield.

## Balance scanning bot (local)

Scanner đã tách sang repo độc lập `../bunny-bot`. Chạy `npm start` ở repo đó
để mở bot API tại `127.0.0.1:18788`. Xem `../bunny-bot/README.md` cho cấu hình,
HTTP contract và giới hạn. Wallet API này cung cấp `/health` và `/bot-wallet`
chỉ đọc, cùng proxy `/bot` tương thích; không còn tự chạy scanner trong process.
Extension gọi bot service trực tiếp và vẫn tự review/ký từng deposit.


## Full-balance Pro inside the extension (local)

Reload built BunnyWalletUI and open **Earn → Pro → Enable Pro**. All approval,
funding and revocation happens in the wallet; the separate bot web page and
content-script portal bridge have been removed. Port 18788 serves backend API only.

The owner grants the agent via a signed `{mode:"full"}` proof and on-chain request.
`fundAllManaged` builds transfers for the exact entire USDC, USDT and wSOL ATAs,
using BigInt. No configurable minimum, reserve or cap. Native SOL remains for fees.
The worker deposits full smart-wallet balances, preserving existing supported
protocol positions and using Jupiter for new positions. A failed/unsupported
market leaves its funds in the smart wallet and is reported separately.

New funds in the personal wallet need owner approval through **Add all available
funds**. Bot never receives owner secrets. Disable with **Turn off Pro**; contract
requires bot confirmation of the owner's request, while owner withdrawals remain
available independently. This is Surfpool only, not a production deployment.

Metadata persists in `SURFPOOL_STAGE/managed-registrations.json`. Canonical worker
source is `bunny-bot/src`; run `node scripts/sync-managed-bot.mjs` to refresh the
standalone API copies. Stage `managed-registry.mjs` and `engine.mjs` with the API.


## Owned assets include Earn

`/state` now returns `holdings` and `bankBalances` per USDC/USDT/wSOL. Total owned
is wallet ATA + bank ATA + receipt-token value in the underlying token. Principal
and receipt shares are not counted again. Base-unit totals use BigInt; display
numbers are serialized separately. Unrealized return is Earn value minus its
remaining principal, before any withdrawal/performance fee. Native SOL is separate.

Assets polls the same snapshot as Earn every five seconds while visible. Valuation
uses actual protocol account exchange prices/assets, not a hardcoded APR. Interest
appears when the protocol updates its account valuation. On a quiet Surfpool fork,
use the existing Earn rate refresh/time tools to exercise that update.

Stage `asset-holdings.mjs` alongside `earn-adapters.mjs`. Check pure accounting with
`node scripts/test-asset-holdings.mjs`. From a prepared disposable API stage,
`node scripts/test-owned-assets.mjs` creates a test wallet, deposits 100 USDC, then
advances the local fork by one day and refreshes Jupiter. Verified: 900 available,
100.012752 in Earn, 1000.012752 total. This is a fork test, not a yield forecast.


## Swap inside the wallet (local)

The Swap tab supports SOL/USDC/USDT/wSOL using fee-aware spendable balances. Wallet funds are used first, then idle bank
funds, then automatic Earn redemption inside the same atomic transaction. `POST /swap/quote` validates exact input,
slippage (0.1/0.5/1%), owner and a 30-second TTL. Quote IDs are owner-bound and
single-use at build. The background vault only accepts a quote ID, never an
arbitrary transaction from a web page. After explicit review it uses a fresh
blockhash from RPC 18999 and submits one atomic transaction to the local fork.

SOL/wSOL wrapping is 1:1 via token instructions. Native SOL uses temporary seeded
accounts and closes only those accounts, preserving any existing wSOL ATA balance.
Other pairs use Raydium Trade API for quotes and pool keys; the pinned official
`@raydium-io/raydium-sdk-v2` 0.2.85-alpha builds the router instruction locally.
No private key is sent to Raydium, and no transaction is sent to mainnet. Quotes
come from mainnet liquidity; a diverged fork may reject a stale price on-chain.
Minimum received is enforced by the router; a failed route does not fall back to
fabricated rates. At least 0.02 native SOL is reserved for fees/account setup.

Install the updated dependencies in the prepared stage and copy `swap-adapter.mjs`
and `swap-logic.mjs` with the API. Validation: `test-swap-logic.mjs` (pure rules),
`test-swap-adapter.mjs` (expiry/owner/replay), `test-swap-flow.mjs` (six local swaps).
The latter creates a disposable wallet and uses faucet tokens. UI also checks
quote expiry, precision and exact owner/network/input binding before review.

Primary integration reference:
https://github.com/raydium-io/raydium-sdk-V2-demo/blob/master/src/trade/swapBaseInInstruction.ts


## Atomic spending from Earn

Send and Swap can use Earn without a separate manual withdrawal. Source order is
wallet ATA → idle smart-wallet ATA → Earn redemption. `/state` reports gross owned
value separately from `spendable`/`spendableUnits`, which deduct the estimated
performance fee on accrued Earn profit. Native SOL remains separate from wSOL.

`POST /spend/preview` binds Send's owner, asset, exact amount and recipient to a
single-use, 120-second review ID. Swap's existing quote also records its funding
sources. If more Earn must be redeemed, or the protocol/fee rate changes adversely,
the build is rejected for a new review. Fees shown are estimates; the program
computes the actual fee on-chain. The current contract redeems the position and
reinvests the remainder, realizing its performance fee on the accrued profit.

The owner signs one transaction containing source redemption, bank-to-owner
transfer and the final send/swap. Owner redemption remains authorized while Pro
is active. Combined transactions are simulated locally before signing; protocol
liquidity, token locks, slippage or compute/account limits can prevent a spend.
There is no fallback that silently performs the withdrawal separately.

Stage `spend-logic.mjs` and `spend-adapter.mjs` with the API. Pure checks:
`node scripts/test-spend-logic.mjs`. `test-auto-spend.mjs` uses a disposable wallet
to verify mixed wallet/Earn payments, automatic redemption + Raydium swap, idle
bank spending, owner spending in Pro, and full rollback if a later instruction
fails. Existing liquid-only swap tests verify that no Earn is redeemed unnecessarily.

Additional validation: `test-spend-adapter.mjs` checks payment owner/recipient/amount
binding, expiry and single use. `test-auto-spend-assets.mjs` verifies wSOL Earn
transfer + native unwrap and Wasabi Earn transfer + Raydium swap. Both passed.

## Transaction signing windows (26 November 2026)

Fee currency is selected in `approval.html`, opened as a separate Chrome popup
window for each requested action. The background worker owns the operation, so
closing the toolbar popup does not discard an ongoing review. Only the original
approval document/window can approve it. Closing the signing window before
submission rejects the current step; previously confirmed steps remain on-chain.

`transaction.request` starts the operation; `transaction.status` and
`transaction.active` expose its public status. Legacy direct-submit vault methods
reject signing requests. The approval window provides explicit confirmation for
each transaction or Pro authorization message. Public-network transfers use SOL;
Surfpool supports USDC, USDT and wSOL fees. The web preview uses the same review
component in a dialog.

The API separates `/paymaster/draft` from `/paymaster/quote`. Changing the fee token
reuses the original compiled action (including consumed Swap/Send quote), replaces
the fee transaction and invalidates the old approval. An insufficient fee-token
balance can be recovered by choosing another token. Submission checks the current
revision again after asynchronous blockhash validation. `/paymaster/prepare` remains
available for existing API clients. `BUNNY_EXTENSION_IDS` accepts a comma-separated
list of explicit unpacked extension IDs for additional local test profiles.

Verified with an isolated Chrome extension profile and disposable Surfpool wallets:

- Send 2 USDC with a USDT fee, including closure of the original toolbar popup.
- Reject without broadcast; a copied approval URL cannot approve the request.
- Earn account setup and Jupiter deposit require separate confirmations.
- Swap review shows the actual token pair, amounts, slippage and minimum output.
- Pro delegation, authorization message and net funding each require confirmation.
- Old signed fee quotes are rejected after a fee change; zero-SOL signing and
  repeated submission of the same transaction remain supported.

UI evidence: `../bunny-wallet-ui/reports/transaction-approval/`. UI checks:
`npm run test:vault` and `npm run build`. API offline checks use the existing
paymaster, multi-funding and swap test suites. `scripts/test-approval-draft.mjs`
runs the additional draft/requote integration checks against the isolated
RPC/API ports 19999/18897; it uses newly generated disposable signers.
