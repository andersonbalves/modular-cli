# Tasks

## 1. api: ScrollView and removal of agent-client

- [x] 1.1 REQ-TUI-17/18: move `transcript-viewport.state.ts` to `tui-components/src/domain/scroll/scroll.state.ts` with its test; add failing tests for the top limit and own-height change first if missing; `vitest run --project tui-components` green
- [x] 1.2 REQ-TUI-17/18: add `ScrollView.tsx` (+ `ScrollView.test.tsx` and an `.int` render test for the scenarios of REQ-TUI-17 and REQ-TUI-18), export it from `index.ts`, update the surface snapshots (`main.d.ts.txt`, `main.runtime.txt`) with `-u` after checking the diff is additive
- [x] 1.3 REQ-AGENT-15: delete `app/api/packages/agent-client`; remove it from `boundaries.config.ts`, `scripts/boundaries.ts`, `test/gates/boundaries.gate.test.ts`, `test/manifests.gate.test.ts`, the workspace and `docs/adr/0001-package-boundaries.md`; `pnpm run boundaries` and `pnpm exec vitest run test/` green
- [x] 1.4 Root tooling: drop `agent-client` from `scripts/dev-link.ts` (+ test) and the `api:publish:dev` loop in `Taskfile.yml`; `pnpm exec vitest run scripts/dev-link.test.ts` green
- [x] 1.5 `pnpm run check` in `app/api` under the memory cap; `task dev:unlink` then `task dev:sync-api`

## 2. core: boundaries

- [x] 2.1 REQ-GATE-06/21: in `app/core` replace the `agent-client` kind with `acp-kit` in `boundaries.config.ts`, `scripts/boundaries.ts` and the gate test (new failing case first: `acp-kit` importing `ui-core`); rename the fixture in `shared-instance-hooks.test.ts`; bump the api dev versions; `pnpm run check` under the cap

## 3. addons-examples: the kit and Devin

- [x] 3.1 REQ-GATE-06/21: same boundaries change in `app/addons-examples` (config, script, gate test with the failing cases written first); `pnpm run boundaries` green
- [x] 3.2 REQ-AGENT-15: create `packages/acp-kit` (package.json with peers `sdk`, `tui-components`, `react`, `ink`, dependency `@agentclientprotocol/sdk`; tsconfig, vitest config, README, AGENTS.md) and move the agent-client sources and tests into it; the chat view uses `ScrollView`; delete `TranscriptViewport` and its reducer; kit tests green
- [x] 3.3 REQ-DEVIN-01: Devin depends on `@modular-cli/acp-kit` (`workspace:^`); update imports, `test/fake-agent.ts`, the contract tests, `package.json` description, README and AGENTS.md; drop `agent-client` from `minimumReleaseAgeExclude`; Devin tests and `verifyAddon` conformance green
- [x] 3.4 REQ-AGENT-15: run `task cli -- devin` with the dev addons and the demo agent (`packages/devin/demo/devin` on PATH); confirm the chat opens with no invalid-hook error and `pgup` scrolls; fix the dev guard if it does not (see design risks)
- [ ] 3.5 `pnpm run check` in `app/addons-examples` under the cap

## 4. Docs, skill, ADR

- [x] 4.1 `app/docs`: remove `agent-client` from `apiPackages` and the reference generator; update `examples/components/agent-wrapper.tsx` to import the kit; rewrite `addons/agentes-acp.mdx` as "writing an ACP addon with `@modular-cli/acp-kit`"; adjust `addons/devin.mdx` and the `tui.mdx` section on full screen to show `ScrollView`; `task docs:check` green
- [x] 4.2 ADR 0024 (API supplies capabilities and generic components; protocols and layouts live in addons), mark ADR 0023's package decision superseded, update `docs/adr/README.md`, `GLOSSARY.md` ("Agent client" → the kit, add "Scroll view") and `docs/ACP_WRAPPERS.md`
- [x] 4.3 Skill `.agents/skills/modular-cli-addon`: SKILL.md and `references/ports.md` point to the kit for ACP and list `ScrollView` among the components (`references/tui.md`)
- [x] 4.4 Re-capture the Devin GIF (`task docs:gifs`) and check its frames still show the chat; `task docs:build` green
- [x] 4.5 REQ-SHOW-03: `ScrollView` is a new export, so the showcase gets its demo, catalog entry and test, and the docs get its component page, example, index row and GIF scenario (no static preview: it needs a parent with a height, like `ProgressBar` and `TaskList` have none); showcase tests and `task docs:check` green

## 5. Gates

- [ ] 5.1 `openspec validate move-acp-to-addon-kit --strict`; commitlint over the new commits; record the commands and results in the PR

## Workflow follow-up

- Archive the change, sync the specs and push to PR #33.
