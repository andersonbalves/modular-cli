# Verification

Run on 2026-12-16, linux-x64 (WSL2), Node.js 26.15.0, pnpm 12.18.0, revision `7963a14`.

## Integration checks (3.1)

| Command | Result |
| --- | --- |
| `pnpm run check` (in `app/core`) | exit 0; boundaries ok (327 modules); 129 test files passed, 3 skipped; 1003 tests passed, 10 skipped |
| `pnpm run build` (in `app/core`) | exit 0 |
| `openspec validate standardize-fcis-architecture --strict` | valid |

New gates exercised by `check`: `test/gates/navigation.test.ts` (REQ-GATE-12, 5 cases), `test/gates/composition.test.ts` (REQ-GATE-11, 9 cases), `engine/src/bootstrap/deferred-providers.test.ts`, the warm `--help`/`--version` spy test in `cli/src/bootstrap/wire.test.ts`, and the provider assertions added to `cli/test/module-load.gate.test.ts`.

Observed while working, unrelated to this change: `manifest-inspector.test.ts` ("returns INSPECTION_TIMEOUT when the manifest hangs at import time", 250 ms timeout) failed in 3 consecutive full engine runs under load and passed in isolation and in the 3 runs after; the base revision passed the same suite once. It looks timing-sensitive and is left for a separate fix.

## Benchmark and acceptance runs (3.2)

Services: `task registry:up`, `task otel:up` (already running). Other unrelated containers were active on the machine, as in the 02 baseline.

| Command | Result |
| --- | --- |
| `node bench/startup.ts --out bench/results/startup-2026-12-16-fcis.json` (revision `7963a14`, clean) | exit 0; 1200 samples, 0 violations |
| `node bench/suite.ts pairs --pairs 1 --workers 4 --out bench/results/suite-2026-12-16-fcis.json` (revision `88fa1a8`, clean) | exit 0; 1 pair, 0 invalid; Cucumber 106/106 in 162 s, Rust 106/106 in 155 s |

The full Gherkin tree includes `@REQ-INST-07` (`consentimento.feature`) and `@REQ-INST-12` (`operacoes-concorrentes.feature`); both executors ran it against the same Verdaccio registry with no failed case.

Startup against the 02 baseline (`bench/results/startup-2026-12-16.json`), medians in ms, warm cache:

| Command | 0 | 20 | 100 | 500 |
| --- | --- | --- | --- | --- |
| `--version` | 151 → 143 | 149 → 145 | 154 → 142 | 171 → 155 |
| `--help` | 141 → 138 | 145 → 149 | 158 → 143 | 177 → 158 |
| `config show --json` | 164 → 169 | 172 → 157 | 178 → 165 | 202 → 183 |
| TUI first render | 497 → 433 | 484 → 469 | 496 → 473 | 495 → 473 |

Across all 60 conditions the median ratio new/baseline is 0.94 (min 0.87, max 1.03); the largest increases (+3.3 % `json` warm/0, +3.1 % `help` warm/20) are within run-to-run noise on this shared machine. No import regression: the probes report 0 violations, and the module-load gate confirms warm `--help`/`--version` load no provided adapter.
