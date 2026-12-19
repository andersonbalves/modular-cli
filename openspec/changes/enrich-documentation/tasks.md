# Tasks

Every group lands its own tests and docs. All work is in `app/docs` unless a path says otherwise. Run heavy suites one at a time under the memory cap from `AGENTS.md`. Commit once per task or coherent group, Conventional Commits with scope `docs` (or `openspec` / `skills`).

## 1. ADR import by scan (REQ-DOC-06)

- [x] 1.1 Red: write `reviewed-content.test.ts` cases for a new accepted ADR, a proposed ADR, a superseded ADR and a malformed ADR over fixtures; first failing test is "publishes an accepted ADR absent from the old list". Verify they fail.
- [x] 1.2 Green: replace the fixed ADR list in `adapters/outbound/reference/reviewed-content.ts` with a scan of `docs/adr/`, keeping the 0018 and 0019 slug overrides as data; verify the tests pass and the built `arquitetura/gerado/decisoes/` lists 0013 to 0017 and 0021 once accepted, and omits 0020.
- [x] 1.3 Add a property test (`.pbt.test.ts`): any set of ADR files yields exactly the accepted ones, sorted, with unique routes; verify it passes.
- [x] 1.4 Update `docs/adr/README.md` index and the Architecture decisions index page text; verify `task docs:check` link check passes.

## 2. Capture planner and real-output scenarios (REQ-DOC-10)

- [x] 2.1 Red: add planner tests in `scenario.test.ts` for the allowed-scenario table (Showcase catalog, same with `--json`, an unknown-command error, empty `addon list`), still rejecting arbitrary argv, environment and paths; first failing test is "accepts `showcase catalog`". Verify they fail.
- [x] 2.2 Green: replace the two hard-coded argument checks in `domain/documentation/capture/scenario.ts` with the fixed table and let `exitCode` be a number constrained per scenario; verify planner tests pass and Hello scenarios are unchanged.
- [x] 2.3 Extend the capture workspace build (`adapters/outbound/capture/prepare.ts`) to build the Showcase and pass it to the Host through the development Addon variable set by the adapter only; verify with an adapter integration test (`.int.test.ts`) that the variable is absent from scenario input and present in the child.
- [x] 2.4 Add the four scenarios to `scenarios/` with expectations taken from real output; verify `task docs:verify` passes at HEAD and fails when an expectation is altered.
- [x] 2.5 Update `capture-examples.flow.ts` flow diagram (`flow.mmd` or its descriptive-name replacement per the AGENTS naming rule), its README traceability table and ADR 0019's Consequences line on the allowlist; verify `pnpm run boundaries` passes.

## 3. Imported diagrams (REQ-DOC-07)

- [x] 3.1 Red: test that a named diagram with a missing source fails with its path; verify it fails first.
- [x] 3.2 Green: add `docs/CLI_STRUCTURE.mmd` and the command execution, watch and self-update flow files to the diagram list; verify the test passes and each page renders with the diagram controls (existing viewer tests).

## 4. Addon authoring track (REQ-DOC-08, REQ-DX-10, REQ-DX-12, REQ-DOC-10)

- [x] 4.1 Extend the `Terminal` component with the new capture ids, the stderr stream and the exit-code caption; verify with typecheck and a build that renders `<Terminal id="unknown-command" />`.
- [x] 4.2 Rewrite the Addon index as an ordered path (who each guide is for, what the reader has at its end) and order `addons/meta.json`; verify each linked guide exists and the footer links follow the order.
- [x] 4.3 Write the headless blocks guide (`blocos`: handlers, the block vocabulary, `--json` envelope, errors, `ui` port) from the skill references; verify every command shown runs against `showcase blocks` and the `hello` Addon.
- [x] 4.4 Write the TUI guide (`tui`: views, components, keys, modes); verify the components and keys named exist in `tui-components` exports and the Showcase catalog.
- [x] 4.5 Write the permissions and trust guide (`permissoes`: declaring, tiers, consent, grants); verify against `openspec/specs/addon-policy` and run `addon permissions` as written.
- [x] 4.6 Write the testing guide (`testes`: `createTestContext`, `runCommand`, `renderBlocks`, `verifyAddon`, views); verify every identifier is a public export of `@modular-cli/sdk` or its testing entry.
- [x] 4.7 Write the watch page (leading flag, CI refusal, `MODULAR_CLI_DEV_ADDONS`, `MODULAR_CLI_WATCH_INTERVAL`, development link rules); verify each rule against `openspec/specs/watch-mode` and ADR 0017.
- [x] 4.8 Write the install and distribute guide from `docs/ADDON_DISTRIBUTION.md` (publish, peers, install sources, trust and consent, update, rollback, uninstall, generations diagram); verify every command runs as written against the local registry.
- [x] 4.9 Write the Showcase page (catalog, blocks, gallery, how it follows the public exports) using the new real-output examples; verify its commands run.
- [x] 4.10 Move what only `docs/INSTALACAO.md` said (requirements, platforms, `--ignore-scripts`, first-run layout, PATH, exit codes, variables) into `documentacao/instalacao.mdx`, delete `docs/INSTALACAO.md` and `docs/ADDON_DISTRIBUTION.md` and fix links in `app/core/packages/modules/self-manager/README.md`, `app/core/packages/runtime/README.md` and `docs/ARCHITECTURE.md`; verify the site build link check passes (REQ-DOC-12).

## 5. Architecture content (REQ-DOC-09)

- [x] 5.1 Rewrite Host pages (boot and command lifecycle, two-stage loading, trust and policy) from `docs/ARCHITECTURE.md`, linking ADR pages for rationale; verify each rule links to its ADR and the link check passes.
- [x] 5.2 Write telemetry and diagnostics pages from `docs/OBSERVABILIDADE.md` and `docs/DIAGNOSTICO.md`, including the audit-event exception; verify against ADRs 0005, 0006 and 0013.
- [x] 5.3 Delete `docs/ARCHITECTURE.md`, `docs/OBSERVABILIDADE.md` and `docs/DIAGNOSTICO.md`; fix the README and any link; verify the link check passes across `README.md`, `AGENTS.md`, `.agents/` and `app/`.

## 6. User track and reference

- [x] 6.1 Write pages for login and session and for troubleshooting (symptom, cause, fix, linked code); self-update and rollback already live in `documentacao/instalacao.mdx` (task 4.10). Verify each code exists in source and each command runs.
- [x] 6.2 Extend `referencia/erros.mdx` with the `--json` success and failure envelopes and the exit codes; global flags stay generated from the compiled CLI help by `CommandIndex` (REQ-DOC-03), so no second declaration is written. Verify the failure example against `modular-cli nope --json`.

## 7. Contributor guide (REQ-DEV-16, REQ-DOC-11, REQ-DOC-12)

- [ ] 7.1 Red: add a check test that fails when `CONTRIBUTING.md` is missing or `README.md` does not link to it.
- [ ] 7.2 Green: write `CONTRIBUTING.md` (OpenSpec required for behavior changes, branch from `origin/main`, atomic Conventional Commits, PR to `main`, FCIS boundaries, unit twin and typed test suffixes, flow and handler names, never commit `dev:link`, heavy suites under the cap, Verdaccio running, optional `agg` installation for GIFs), linking `AGENTS.md`; verify the check passes.
- [ ] 7.3 Replace `arquitetura/contribuicao.mdx` with a short summary and link; delete `docs/EVIDENCIA_DE_TESTES.md` after moving its still-valid points; verify the link check passes.
- [ ] 7.4 Verify rules in `CONTRIBUTING.md` agree with `AGENTS.md` by a reviewer checklist recorded in the PR.

## 8. Component demo GIFs (REQ-GIF-01 to REQ-GIF-06, REQ-DEV-15, REQ-DX-11)

- [ ] 8.1 Write ADR 0021 (versioned GIFs as a scoped exception to ADR 0019, `agg` as optional tool) as `proposed`; update `docs/adr/README.md`; verify the ADR scan lists it only once accepted.
- [ ] 8.2 Red: unit tests for the pure derivation (one scenario per catalog component, none for exclusions, stable order, per-component key script) and the size check (uniform, landscape); first failing test is "derives one scenario per catalog component". Verify they fail.
- [ ] 8.3 Green: implement the derivation and size check in `domain/documentation/gifs/`; add a property test that scenarios equal catalog minus exclusions; verify all pass.
- [ ] 8.4 Implement outbound adapters (catalog read from Showcase `dist`, `agg` process with bounded redacted stderr, staged atomic promotion) and `generate-component-gifs.flow.ts` with its `.flow.mmd` from design.md and README traceability table; verify with adapter integration tests including interruption (exit 130, previous GIFs kept).
- [ ] 8.5 Add optional-tier support to `scripts/check-tools.mjs` with `agg` (tested v1.9.0) and the `docs:gifs` Taskfile task; verify setup passes without `agg` and `task docs:gifs` stops naming `agg` and its installation page.
- [ ] 8.6 Add the build completeness check (missing and orphan GIFs, no byte comparison) and copy `docs/media/` into the static assets; verify both failure cases and a successful build without `agg` installed.
- [ ] 8.7 Run `task docs:gifs`; tune size (about 100x28), palette and idle limits against the content width; commit `docs/media/**`; verify landscape, infinite loop, uniform size and a total size under the budget recorded in the PR.
- [ ] 8.8 Embed each GIF on its component reference page with alt text and keys, reserved height and a play control under reduced motion, and the gallery overview in the Showcase and `tui-components` READMEs; verify with page tests, the 390 px check and a build with external requests blocked.

## 9. Final integration

- [ ] 9.1 Accept ADR 0021, update `GLOSSARY.md` if a term was added, and update `openspec/specs` through archive; verify `openspec validate enrich-documentation --strict` passes.
- [ ] 9.2 Run `task check` and `task docs:build` and `task docs:verify` one at a time under the memory cap, with logs; record the actual commands, results and `Memory peak` in the PR.
- [ ] 9.3 Open the site from the static export under a base path and follow the Addon path end to end; verify navigation, search, themes, GIFs and diagrams with external requests blocked.

## Workflow follow-up

- Archive the change after the checks pass; commit the archive and spec sync.
- Push the branch with `git push -u origin <branch>:<branch>` and open a PR to `main`.
