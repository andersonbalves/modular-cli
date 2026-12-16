# Tasks

## 1. Baseline

- [x] 1.1 REQ-PERF-01 — Write failing sample aggregation and cache fixture tests. Verify median, missing metrics, p95 sample guard and failure counts on known inputs.
- [x] 1.2 REQ-PERF-01 — Build isolated matrix fixtures and measure help, version, JSON and first TUI render. Save raw baseline and document reproduction with platform, revision, imports and RSS.
- [x] 1.3 REQ-PERF-01 — Run the existing warm module-load gate and single-stale-entry probe. Record cold imports against REQ-CMD-10 and REQ-DISC-03/04 without changing their contracts.

## 2. TypeScript controls

- [x] 2.1 REQ-PERF-02, REQ-RUN-01 — First add failing phase accounting tests for setup, overlapping workers, cleanup and total wall time. Capture the unchanged Cucumber baseline and verify all scenarios appear.
- [x] 2.2 REQ-PERF-02, REQ-RUN-01 — Group steps by business vocabulary and isolate shared fixtures, homes and service resets. Verify selected IDs and effects against the original run and document serial and parallel commands.

## 3. Rust and parity

- [x] 3.1 REQ-RUN-01, REQ-RUN-02 — Write failing PT-BR discovery fixtures for tags, outlines, backgrounds, undefined steps and duplicates. Compare expanded IDs with Cucumber.
- [x] 3.2 REQ-RUN-01, REQ-RUN-02 — Build the release Cargo runner and lifecycle hooks. Pass a pilot covering JSON, signals, registry failures and concurrent writers with no production imports.
- [x] 3.3 REQ-RUN-01, REQ-RUN-02 — Port remaining steps including identity, installation and collector assertions. Verify zero omissions over the full feature tree and the original TS command without Cargo. Document both entry points.
- [x] 3.4 REQ-RUN-01, REQ-RUN-02 — Inject assertion and startup failures. Implement a parity diff and verify nonzero status for every missing, skipped or divergent case with safe step diagnostics.

## 4. Comparison

- [x] 4.1 REQ-PERF-02, REQ-RUN-02 — Test mismatched environments first. Alternate matched serial and parallel pairs with fixed services and binary. Publish raw results, setup, CI total, RSS, flakes and timing distributions. Verify invalid pairs are excluded and both commands remain available.
- [x] 4.2 REQ-PERF-02, REQ-RUN-02 — Reconcile the flow.mmd and README evidence with the implementation, update the glossary where terms changed, record the ADR on coexistence of acceptance runners and update docs/ROADMAP.md. Verify links and requirement IDs.

## 5. Integration checks

- [x] 5.1 REQ-PERF-01, REQ-PERF-02, REQ-RUN-01, REQ-RUN-02 — Run pnpm run check and pnpm run build in app/core. Record commands, versions and results including openspec validate benchmark-and-compare-acceptance-runners --strict.
- [x] 5.2 REQ-PERF-01, REQ-PERF-02, REQ-RUN-01, REQ-RUN-02 — Run both complete suites and the paired report. Record the commands and verify the comparison is valid without selecting a winner.
