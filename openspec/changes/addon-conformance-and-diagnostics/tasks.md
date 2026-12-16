# Tasks

## 1. SDK conformance

- [ ] 1.1 REQ-TKIT-08 — Write failing public testing-entry tests for valid manifests, unsupported API, eager loaders, broken serialization, cancellation, no TTY and declared views. Verify invalid manifests invoke no handler.
- [ ] 1.2 REQ-TKIT-08 — Implement structured check results with deterministic fakes. Verify JSON against logical outcomes and update API snapshots, testing docs and .claude/skills/modular-cli-addon.

## 2. External matrix

- [ ] 2.1 REQ-TKIT-09 — First make contract-smoke fail on a missing pinned release or removed export. Verify a disposable external consumer uses published artifacts without workspace links.
- [ ] 2.2 REQ-TKIT-09 — Pin host, SDK and addon versions. Run current host with previous compatible addon and reverse where supported. Document exact artifacts, unsupported combinations and offline failures.

## 3. Read-only host queries

- [ ] 3.1 REQ-DIAG-01, REQ-DIAG-02 — Write failing health and catalog projection tests for missing, corrupt, stale, disabled and secret-bearing data. Generate permutations and verify stable ordering and unknown effects.
- [ ] 3.2 REQ-DIAG-01, REQ-DIAG-02 — Add the three self routes and read-only snapshot path. Test byte-identical homes, absent-home preservation, no network, no imports and no writes even with pending recovery.
- [ ] 3.3 REQ-DIAG-01, REQ-DIAG-02 — Add PT-BR @REQ-DIAG-01 and @REQ-DIAG-02 features and steps for both runners. Verify PT-BR and JSON, exit 4 for unknown paths and coexistence with an addon named doctor. Document examples and schema.

## 4. Example consumers

- [ ] 4.1 REQ-TKIT-08, REQ-TKIT-09 — Run failing conformance fixtures in the examples before wiring the public helper. Verify shipped examples pass through the public entry and retain incompatible-version diagnostics.
- [ ] 4.2 REQ-TKIT-08, REQ-TKIT-09 — Reconcile the flow.mmd and README evidence with the implementation, update the glossary where terms changed, record the ADR on read-only diagnostics and conformance versioning and update docs/ROADMAP.md. Verify links and requirement IDs.

## 5. Integration checks

- [ ] 5.1 REQ-TKIT-08, REQ-TKIT-09, REQ-DIAG-01, REQ-DIAG-02 — Run task check and task verify:isolation. Record commands, versions and results including openspec validate addon-conformance-and-diagnostics --strict.
- [ ] 5.2 REQ-TKIT-08, REQ-TKIT-09, REQ-DIAG-01, REQ-DIAG-02 — Build the core and run both suites with disposable services. Record paired diagnostics and external consumer matrix results.
