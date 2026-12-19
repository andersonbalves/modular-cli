# Proposal

## Why

The `devin` chat runs inline today: it shares the terminal's scrollback, the prompt drifts down as the conversation grows, and there is no way to scroll back through a long transcript. A coding-agent chat reads better as a full-screen program (like vim or htop), with the prompt fixed at the bottom. The documentation also has no example of the addon running, and some of what `add-devin-acp-addon` added to the SDK and Host is not in the guides yet.

## What Changes

- **Full-screen views (public contract, additive).** A TUI module MAY export `fullScreen: true`. The Host then mounts the view in the terminal's alternate screen buffer (Ink's `alternateScreen`) and restores the previous content when the view ends. `tui-components` exports `useScreen()` (`fullScreen`, `rows`, `columns`) so a view can lay itself out. Addons that do not opt in are unchanged.
- **Agent chat layout in full screen.** `AgentChatView` keeps the prompt, the status bar and the key hints at the bottom and fills the rest with the transcript. `pgup` and `pgdown` scroll it by a page, and new output follows the latest lines only while the reader is at the bottom. Inline mode keeps today's `<Static>` rendering.
- **`devin` runs full screen.**
- **Reproducible demo of the `devin` addon.** A GIF recorded by the documentation capture pipeline, with a scripted ACP agent named `devin` placed on `PATH` only for that recording (no Devin account, no network). The completeness check requires it and the Devin page shows it.
- **Guides.** Cover `--grant-spawn` and `--revoke-spawn` in the user guide, `valueOptional` and `fullScreen` in the SDK guides, `useBackHandler` for `esc`, and the full-screen chat in the ACP wrapper guide and the Devin page.

## Capabilities

### New Capabilities
- None.

### Modified Capabilities
- `addon-contract`: a TUI module may ask for a full-screen view.
- `tui-components`: `mountTui` renders full-screen views in the alternate screen, and `useScreen` exposes the screen.
- `agent-client`: full-screen layout with a fixed prompt and a scrollable transcript.
- `devin-addon`: the chat runs full screen.
- `component-demo-gifs`: a demo of the `devin` example addon.

## Impact

- Packages: `@modular-cli/sdk` (`TuiModule.fullScreen`), `@modular-cli/tui-components` (`mountTui`, `useScreen`), `@modular-cli/agent-client`, `@modular-cli/cli` (passes the module flag), `addon-devin`, `app/docs` (capture environment, GIF check, guides).
- Contract: additive. An older Host ignores `fullScreen` and mounts the view inline. An addon that uses `useScreen` needs a Host with this `tui-components`.
- Risk: rules. The alternate screen has no scrollback, so the transcript must scroll inside the view. Ink ignores `alternateScreen` outside an interactive terminal, so `TUI_REQUIRED` is unchanged.
- ADR 0023 gains the full-screen decision; GLOSSARY gains **Full-screen view**.
