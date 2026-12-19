# Proposal

## Why

Addons should own their whole screen design (see `move-acp-to-addon-kit`), but the Host still needs a stable place of its own on every screen: to tell the user which addon and command they are in, and later to show its own notices. Without a reserved frame, any Host message has to be drawn by each addon, which brings gatekeeping back. Today `mountTui` draws only the view.

## What Changes

- The Host draws a **frame** around every addon and module view it mounts: a one-line header naming the addon and command, and a reserved footer. The footer is drawn only when the Host has something to show; nothing uses it yet, so today it takes no space.
- `useScreen()` reports the **body** size: the terminal rows less the rows the frame uses. A full-screen view fills the body below the header.
- The full-screen chat of the ACP kit fills the body instead of the whole terminal.
- Key hints stay as they are: each view draws its own `KeyHintBar`; the Host still only handles the reserved keys.
- Component and addon GIFs of the docs are re-captured, since every view now shows the header.

Non-goals: footer content (notices, status), Host-drawn key hints, a way for an addon to hide the frame, frames for the Host's own screens outside addon views (group selector, path consent), headless output.

Risk level: **rules** — it changes what every TUI view looks like and the meaning of `useScreen().rows` (a public `tui-components` contract added in this same PR, not released yet).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tui-components`: Host frame header and reserved footer (REQ-TUI-19/20); `useScreen()` reports the body size (REQ-TUI-16).
- `addon-contract`: full-screen views are drawn below the Host header (REQ-ADDON-10).
- `agent-client`: the full-screen chat fills the body (REQ-AGENT-14).

## Impact

- `app/api/packages/tui-components`: `mountTui` gains `commandPath` and wraps the view in the frame; `TerminalProvider`/`useScreen` subtract the frame rows; tests and surface snapshots.
- `app/core`: `TuiRunRequest` gains `commandPath` (from `run-command.flow.ts`, which already has it); `launch-addon-view.ts` passes it; acceptance features that assert on TUI output may need the header line.
- `app/addons-examples`: ACP kit chat test expectations (rows); showcase demos unaffected in code.
- `app/docs`: re-captured GIFs under `docs/media/components` and `docs/media/addons`; `addons/tui.mdx` documents the frame and the body size; skill `references/tui.md`; GLOSSARY "Host frame"; ADR 0024 (from `move-acp-to-addon-kit`) gains the frame as the Host's reserved area.
- Depends on `move-acp-to-addon-kit` (the chat lives in the kit).
