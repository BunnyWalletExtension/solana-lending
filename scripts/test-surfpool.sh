#!/usr/bin/env bash
set -euo pipefail

# Build and test an isolated Program ID; never change the configured public deployment.
repo_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
review_dir="$(mktemp -d "${TMPDIR:-/tmp}/bunny-surfpool.XXXXXX")"
rpc_port="${SURFPOOL_PORT:-18999}"
ws_port="$((rpc_port + 1))"
rpc_url="http://127.0.0.1:${rpc_port}"
report_dir="${SURFPOOL_REPORT_DIR:-${repo_dir}/reports/surfpool}"
surfpool_pid=""
cleanup() {
  if [[ -n "${surfpool_pid}" && "${SURFPOOL_KEEP_RUNNING:-0}" != "1" ]]; then
    kill "${surfpool_pid}" 2>/dev/null || true
  fi
}
trap cleanup EXIT
for bin in node npm cargo anchor solana solana-keygen surfpool python3 curl rsync rg; do
  command -v "$bin" >/dev/null || { echo "Missing executable: $bin" >&2; exit 1; }
done
mkdir -p "${review_dir}/scripts" "${review_dir}/target/deploy" "${review_dir}/target/idl" "${report_dir}"
cp "${repo_dir}/Cargo.toml" "${repo_dir}/Cargo.lock" "${repo_dir}/package.json" "${repo_dir}/package-lock.json" "${review_dir}/"
rsync -a "${repo_dir}/programs/" "${review_dir}/programs/"
cp "${repo_dir}/scripts/surfpool-logic.mjs" "${review_dir}/scripts/"
cd "${review_dir}"
solana-keygen new --no-bip39-passphrase --silent --outfile test-payer.json >/dev/null
solana-keygen new --no-bip39-passphrase --silent --outfile target/deploy/solana_lending-keypair.json >/dev/null
review_program_id="$(solana-keygen pubkey target/deploy/solana_lending-keypair.json)"
python3 - "${review_program_id}" "${review_dir}" "${rpc_url}" <<'PY'
from pathlib import Path
import re, sys
program_id, root, rpc_url = sys.argv[1:]
p=Path('programs/solana-lending/src/lib.rs')
p.write_text(re.sub(r'declare_id!\("[^"]+"\)', f'declare_id!("{program_id}")', p.read_text()))
Path('Anchor.toml').write_text(f'''[programs.localnet]
solana_lending = "{program_id}"
[provider]
cluster = "{rpc_url}"
wallet = "{root}/test-payer.json"
''')
PY
printf 'Build/test directory: %s\nLocal Program ID: %s\n' "${review_dir}" "${review_program_id}"
npm ci --ignore-scripts --no-audit --no-fund >"${review_dir}/npm.log" 2>&1
CARGO_TARGET_DIR="${review_dir}/target" cargo build-sbf --arch v1 \
  --manifest-path programs/solana-lending/Cargo.toml --sbf-out-dir target/deploy -- --locked \
  >"${review_dir}/build.log" 2>&1
if rg -q 'Stack offset|overwrites values in the frame' "${review_dir}/build.log"; then
  echo "Build emitted unsafe stack diagnostics; see ${review_dir}/build.log" >&2
  exit 1
fi
CARGO_TARGET_DIR="${review_dir}/target-idl" anchor idl build --skip-lint --out target/idl/solana_lending.json -- --locked \
  >"${review_dir}/idl.log" 2>&1
if ! curl --max-time 2 -fsS -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' "${rpc_url}" >/dev/null 2>&1; then
  surfpool start --port "${rpc_port}" --ws-port "${ws_port}" --no-tui --no-studio --no-deploy --network mainnet \
    --airdrop-keypair-path "${review_dir}/test-payer.json" --log-path "${review_dir}/surfpool-logs" \
    >"${review_dir}/surfpool.log" 2>&1 &
  surfpool_pid="$!"
  ready=0
  for attempt in {1..60}; do
    if curl --max-time 2 -fsS -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' "${rpc_url}" >/dev/null 2>&1; then ready=1; break; fi
    sleep 0.5
  done
  [[ "${ready}" == "1" ]] || { echo "Surfpool startup failed: ${review_dir}/surfpool.log" >&2; exit 1; }
fi
solana airdrop 100 --url "${rpc_url}" --keypair test-payer.json >/dev/null
# Reserve space on the initial deploy to avoid newer CLI auto-extend instructions
# that Surfpool 0.10.x does not implement.
solana program deploy target/deploy/solana_lending.so --program-id target/deploy/solana_lending-keypair.json \
  --url "${rpc_url}" --keypair test-payer.json --use-rpc --max-len 1500000 --no-auto-extend \
  >"${review_dir}/deploy.log" 2>&1
status=0
SURFPOOL_RPC_URL="${rpc_url}" ANCHOR_WALLET="${review_dir}/test-payer.json" \
  TEST_MAINNET_JUPITER="${TEST_MAINNET_JUPITER:-1}" TEST_REPORT="${report_dir}/results.json" \
  node scripts/surfpool-logic.mjs | tee "${report_dir}/console.log" || status="$?"
cp "${review_dir}/build.log" "${report_dir}/build.log"
cp "${review_dir}/target/idl/solana_lending.json" "${report_dir}/idl.json"
printf 'Reports: %s\nProgram keys remain only in: %s\n' "${report_dir}" "${review_dir}"
exit "${status}"
