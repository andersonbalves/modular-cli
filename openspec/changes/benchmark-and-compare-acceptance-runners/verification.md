# Verification

Run on 2026-12-16, linux-x64 (WSL2), Node.js 26.15.0, pnpm 12.18.0, cargo 1.100.1.

## Integration checks (5.1)

| Command | Result |
| --- | --- |
| `pnpm run check` (in `app/core`) | exit 0; 124 test files passed, 2 skipped; 973 tests passed, 9 skipped |
| `pnpm run build` (in `app/core`) | exit 0 |
| `openspec validate benchmark-and-compare-acceptance-runners --strict` | valid |
| `cargo test --release`, `cargo clippy --release --all-targets` (in `app/core/acceptance-rs`) | passed, no warnings |
