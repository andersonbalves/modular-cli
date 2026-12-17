# Tasks

Prerequisite: `organize-flow-and-adapter-layout` is archived and merged.

Every twin task follows the same definition of done: the test is beside its source, exercises the file's exports, was seen failing once, and the file leaves `baseline`.

## 1. Rule and gate (REQ-GATE-13, REQ-GATE-18)

- [x] 1.1 Write ADR 0015 and mark ADR 0012 partially superseded; verify both cross-reference
- [x] 1.2 Write failing tests in `app/core/test/gates/evidence.test.ts` (grouped is not a twin, retired suffix, plain test without source, `fast-check` outside `.pbt.test`), then change `scripts/evidence.ts`; verify they pass
- [x] 1.3 Copy the script to `app/api` and `app/addons-examples`, remove `groups` from the three configs and fill `baseline`; verify `pnpm run evidence` exits 0 in each
- [x] 1.4 Document the suffixes in the root and package `AGENTS.md`; verify the five suffixes are listed

## 2. Renames and splits (REQ-GATE-18)

- [x] 2.1 Rename grouped, `.integration`, `.registry` and `test/gates` suites to their typed suffix with `git mv`, fixing traceability links; verify the same test count runs
- [x] 2.2 Move `fast-check` properties into `.pbt.test` files, project by project (api, core, addons-examples); verify the test count is unchanged and seeds still replay
- [ ] 2.3 Enable the naming findings as blocking in the three projects; verify `pnpm run evidence` passes

## 3. api twins (REQ-GATE-13)

- [ ] 3.1 `sdk`: write the missing twins, starting with `testing/instrument-loaders` and `testing/json-equality`; enforce `packages/sdk/src/`; verify evidence passes with no sdk baseline
- [ ] 3.2 `tui-components`: write the twins (domain first, then tui); enforce `packages/tui-components/src/`; verify the same

## 4. core twins (REQ-GATE-13)

- [ ] 4.1 `engine/domain`: write the twins (diagnostics, home, discovery, others); enforce `engine/src/domain/`
- [ ] 4.2 `engine/application`: write the twins per domain folder; enforce `engine/src/application/`
- [ ] 4.3 `engine/adapters`, `bootstrap` and root files: write the twins; enforce `engine/src/`
- [ ] 4.4 `module-api` and `modules/*`: write the twins; enforce their `src/`
- [ ] 4.5 `cli`: write the twins, including the five files missing today; enforce `packages/cli/src/`

## 5. addons-examples twins (REQ-GATE-13)

- [ ] 5.1 Write the twins and enforce `packages/`; verify evidence passes

## 6. Gates

- [ ] 6.1 Verify every `baseline` is empty, run `pnpm run check` in the three projects and the acceptance suite; record commands, results and test duration
