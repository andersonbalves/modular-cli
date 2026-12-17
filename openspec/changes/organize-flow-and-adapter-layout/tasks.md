# Tasks

## 1. Baseline

- [x] 1.1 Record the output of `pnpm run check` for the three projects and the `evidence` counts per project, to compare at the end

## 2. Naming gate (REQ-GATE-17, REQ-GATE-12)

- [x] 2.1 Write failing gate tests `app/core/test/gates/naming.test.ts` (generic name, duplicate name, clean tree), then implement the rule in `scripts/boundaries.ts`, not yet wired into the failing exit; verify the tests pass
- [x] 2.2 Update `navigation.test.ts` to expect `<name>.flow.ts` / `<name>.flow.mmd` (red), then change the navigation check; verify the gate tests pass

## 3. Renames (REQ-GATE-17)

- [x] 3.1 Rename engine flow sources, diagrams and flow tests per design decision 1 with `git mv`; fix imports and README links; verify `typecheck` and `vitest run packages/engine`
- [x] 3.2 Rename module `flows.ts`, `flow.mmd` and every `handlers.ts` (with tests) in `app/core`, including lazy `import()` targets; verify `vitest run packages/modules`
- [x] 3.3 Rename diagrams in `bench/` and `experimental/` and the `handlers.ts` of `app/addons-examples`; verify each project's tests
- [x] 3.4 Copy the gate script change to `app/api` and `app/addons-examples` and enable the rule in all three; verify `pnpm run boundaries` passes in each

## 4. Addon flows (REQ-GATE-11, REQ-GATE-12)

- [ ] 4.1 Change the composition scope to the listed flows (design decision 3); verify `composition.test.ts` passes
- [ ] 4.2 `git mv` the five addon flows into `flows/<flow>/` and fix imports; verify the addon suites pass unchanged
- [ ] 4.3 Write `.flow.mmd` and `README.md` (traceability table) for `prepare`, `commit`, `addon-update`, `rollback`, `uninstall`, and add all six to `migratedFlows`; verify `flow-navigation` passes

## 5. Outbound adapters

- [ ] 5.1 `git mv` into `auth/`, `telemetry/` and `self/`; update imports, the `./telemetry-worker` export, `vitest.coverage.ts`, `evidence.config.ts` and `boundaries.config.ts`; verify evidence counts match task 1.1 and `pnpm run build` plus the telemetry worker tests pass

## 6. Documentation

- [ ] 6.1 Amend ADR 0011 (names, listed composition scope) and update `AGENTS.md` files, READMEs, `docs/ARCHITECTURE.md`, the `openspec/config.yaml` design rule and the `modular-cli-addon` skill; verify the traceability report has no broken link
- [ ] 6.2 State in the root `AGENTS.md` that the project naming overrides the `flow.mmd` of the generic FCIS skills; verify the text names both forms

## 7. Gates

- [ ] 7.1 Run `pnpm run check` in `app/api`, `app/core`, `app/addons-examples` and the acceptance suite; record commands and results, comparing with task 1.1

## Workflow follow-up

- Archive the change before applying `require-test-twins`.
