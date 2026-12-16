# Verification

Run on 2026-12-16, linux-x64 (WSL2), Node.js 26.15.0, pnpm 12.18.0, cargo 1.100.1.

## Integration checks (5.1)

| Command | Result |
| --- | --- |
| `pnpm run check` (in `app/core`) | exit 0; 124 test files passed, 2 skipped; 973 tests passed, 9 skipped |
| `pnpm run build` (in `app/core`) | exit 0 |
| `openspec validate benchmark-and-compare-acceptance-runners --strict` | valid |
| `cargo test --release`, `cargo clippy --release --all-targets` (in `app/core/acceptance-rs`) | passed, no warnings |

## Full tree (3.3)

| Command | Result |
| --- | --- |
| Cucumber, serial and `--parallel 4` | 106/106; no difference in IDs, steps or process exits between them |
| Rust, serial | 105/106; the one failure was a teardown defect of the runner (a purged CLI home), fixed afterwards |
| Rust, `--workers 4` | 106/106; no difference from Cucumber `--parallel 4` |
| Cucumber through `pnpm ... run test --parallel 4` with `cargo` off `PATH` | 106/106 |

## Paired comparison (4.1)

`node bench/suite.ts pairs --pairs 20 --workers 1,4 --clean --out bench/results/suite-2026-12-16.json`, on revision `61830cb`, was interrupted after 10 pairs: 7 valid, 3 invalid and excluded from the distributions (flakes in `sessao-em-addons.feature:71` and `cache-de-manifestos.feature:21`). No p95, which needs 20 samples. The maintainer accepted this sample instead of the full run.

The teardown was fixed afterwards (`18d71f8`): removing a scenario home is retried while the detached telemetry worker writes into it. After the fix each of the two scenarios passed 15 times in a row under Cucumber.

## Final check (5.2)

On revision `18d71f8`, clean tree:

| Command | Result |
| --- | --- |
| `node bench/suite.ts pairs --pairs 1 --workers 4 --out bench/results/suite-check-2026-12-16.json` | exit 0; 1 pair, 0 invalid; Cucumber 106/106 in 191 s, Rust 106/106 in 183 s |
| `pnpm run check` (in `app/core`) | 124 test files passed, 2 skipped; 974 tests passed, 9 skipped |
| `cargo test --release` (in `app/core/acceptance-rs`) | passed |
| `openspec validate benchmark-and-compare-acceptance-runners --strict` | valid |

Both executors and the paired report remain available. No winner is selected.

## Induced failures (3.4)

| Command | Result |
| --- | --- |
| `ACCEPTANCE_PARITY=1 pnpm exec vitest run test/acceptance-parity` (in `app/core`) | passed: `node bench/suite.ts parity parity-fixtures/failures` exits 1 and both executors name the same step at `falhas.feature` lines 8, 13 and 17 |
