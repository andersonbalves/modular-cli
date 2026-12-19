# Tasks

Branch: `feat/add-devin-acp-addon` (PR #33, by the user's choice). Failing tests first in every group.

## 1. Full-screen mount

- [x] 1.1 [REQ-ADDON-10] `TuiModule.fullScreen?: boolean` in the SDK, with TSDoc and the surface snapshot updated. Verify: `pnpm --dir app/api run check` scope `sdk` green.
- [x] 1.2 [REQ-TUI-16] `mountTui({ fullScreen })` passes `alternateScreen` to Ink and provides the screen context; `useScreen()` exported. Tests: the flag reaches Ink, and `useScreen` inside and outside the mount. Verify: tests green.
- [ ] 1.3 [REQ-ADDON-10] `launchAddonView` passes the module's `fullScreen`. Test in `@modular-cli/cli`. Verify: tests green.

## 2. Full-screen chat

- [x] 2.1 [REQ-AGENT-14] Tests: fixed prompt at the bottom with a long transcript, `pgup`/`pgdown`, output while scrolled up, inline unchanged. Implement the viewport (design D3). Verify: agent-client tests green.

## 3. Devin

- [ ] 3.1 [REQ-DEVIN-02] The devin TUI module exports `fullScreen: true` (test in `index.test.ts`). `task dev:sync-api` for the new API. Verify: examples check green.

## 4. Demo GIF

- [ ] 4.1 [REQ-GIF-07] `packages/devin/demo/devin`: scripted ACP agent (design D4), with a test that it answers `initialize`, `session/new` and `session/prompt`. Verify: test green.
- [ ] 4.2 [REQ-GIF-07] Capture environment for `devin` scenarios (dev addon and `PATH`), the devin GIF scenario and job, and the completeness check for `docs/media/addons/devin.gif`. Tests in `app/docs`. Run `task docs:gifs`, look at the GIF and commit it. Verify: `task docs:build` green.

## 5. Documentation

- [ ] 5.1 Guides: `--grant-spawn`/`--revoke-spawn` in `documentacao/addons.mdx`; `valueOptional` in `sdk/comandos.mdx`; `fullScreen` and `useScreen` in `sdk/telas.mdx` and `tui.mdx`; `useBackHandler` for `esc` in `tui.mdx`; full screen and keys in `agentes-acp.mdx`; the GIF, full screen and mentions on `addons/devin.mdx`; devin README. Verify: `task docs:check` green.
- [ ] 5.2 ADR 0023 (full-screen decision), GLOSSARY **Full-screen view**, `modular-cli-addon` skill (`fullScreen`, `useScreen`). Verify: links resolve in `task docs:build`.

## 6. Gates

- [ ] 6.1 `pnpm run check` in api, core and examples, under the memory cap; `openspec validate add-fullscreen-tui-views`. Verify: green.
