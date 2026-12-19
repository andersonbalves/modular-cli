# Test evidence: add-devin-acp-addon

Run on 2026-12-19, branch `feat/add-devin-acp-addon` at `c96973e`, with the development link inactive. Each heavy suite ran alone under the cap from AGENTS.md (`systemd-run --user ... -p MemoryMax=10G -p MemorySwapMax=0 taskset -c 0-3`).

| Command | Result | Memory peak |
| --- | --- | --- |
| `pnpm run check` in `app/api` | success | 662 MB |
| `pnpm run check` in `app/core` | success, after fixing an unreleased lock in a new spawn test that Vitest reported as an unhandled `FileHandle` error | 707 MB |
| `pnpm run check` in `app/addons-examples` | success | 545 MB |
| `task verify:isolation` | success (api, core and examples copied alone) | 2.3 GB |
| `task docs:check` | success | 1.2 GB |
| `task docs:build` | success, after adding the four component GIFs and the missing TSDoc on `AgentChatViewProps` | 5.0 GB |
| `task dev:sync-api` (last of several) | success | 646 MB |
| Acceptance `processos-de-addons` + `consentimento` | 9/9 scenarios | 208 MB |
| Acceptance `sessao-em-addons` + `propagacao` + `configuracao` | 13/13 scenarios | 248 MB |
| Acceptance `addon-devin` (`CI=true`: `TUI_REQUIRED`, exit 2) | 1/1 scenario | 385 MB |
| `task devin:smoke` against Devin 3000.17.20 | `stopReason: end_turn`, exit 0 | — |
| `openspec validate add-devin-acp-addon` | valid; only warning is the long text of REQ-GATE-06 (already there) | — |

## Traceability

Every requirement in this change's delta has at least one test or feature tagged with its ID. Checked with a grep over `*.test.ts(x)` and `*.feature` under `app/`:

- REQ-AGENT-01..13, REQ-DEVIN-01..05
- REQ-PORT-01, 11, 12, REQ-POL-04, 06, REQ-INST-07
- REQ-ADDON-04, 08, REQ-TKIT-03, 11
- REQ-TUI-04, 05, 11..15, REQ-GATE-06, 21

REQ-DEVIN-06..08 were removed from the delta and deferred to issue #32.

## Not verified

- A manual run of `task dev:watch -- devin` in a real terminal (7.2). The `@` flow is covered by view tests with a scripted agent and by the recorded traffic.
- Rust executor parity for the new step: `cargo check` passes, but the `acceptance:parity` run was not executed.
