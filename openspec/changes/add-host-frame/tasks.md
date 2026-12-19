# Tasks

## 1. api: frame in tui-components

- [x] 1.1 REQ-TUI-19: failing tests for `frameHeader` (root, subcommand, cut) and a `.pbt` width property; implement `src/domain/frame/frame-header.ts`; tests green
- [x] 1.2 REQ-TUI-16/19/20: failing `mount-tui.test.tsx` cases (header first row, subcommand header, full-screen view ends on the last row, `useScreen().rows` = rows − 1); add `commandPath` to `MountTuiOptions`, the private `HostFrame` and `reservedRows` in `TerminalProvider`; update surface snapshots after checking the diff; `pnpm run check` in `app/api` under the cap
- [x] 1.3 `task dev:unlink` (if linked) and `task dev:sync-api`

## 2. core: forward the command path

- [x] 2.1 REQ-TUI-19: failing assertions in `run-command.flow.test.ts` and `launch-addon-view.test.ts` that `commandPath` reaches `mountTui`; add `TuiRunRequest.commandPath` and forward it; tests green
- [x] 2.2 Bump the api dev versions; `pnpm run check` in `app/core` under the cap, then the acceptance run; update TUI expectations that now see the header

## 3. addons-examples

- [ ] 3.1 REQ-AGENT-14: update the kit's full-screen chat test to expect the header row; bump api versions; `pnpm run check` in `app/addons-examples` under the cap
- [ ] 3.2 Run `task cli -- devin` with the demo agent in a 30-row terminal: header on row 1, chat footer on the last rows, `pgup` scrolls

## 4. Docs, skill, ADR

- [ ] 4.1 `addons/tui.mdx` and `addons/sdk/telas.mdx`: the Host frame, the reserved footer and that `useScreen()` gives the body size; skill `.agents/skills/modular-cli-addon/references/tui.md`; GLOSSARY "Host frame"; ADR 0024 gains the frame as the Host's reserved area
- [ ] 4.2 Re-capture every GIF (`task docs:gifs`), review sample frames of a component and of Devin, then `task docs:check` and `task docs:build` green

## 5. Gates

- [ ] 5.1 `openspec validate add-host-frame --strict`; commitlint over the new commits; record commands and results in the PR

## Workflow follow-up

- Archive after `move-acp-to-addon-kit`, sync the specs and push to PR #33.
