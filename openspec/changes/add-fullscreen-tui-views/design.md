# Design

## Context

Ink 8 (the Host's copy) has `render(..., { alternateScreen: true })`. It switches to the alternate buffer, replays `<Static>` output on full clears and restores the primary screen on unmount. Views receive no screen information today, and `mountTui` renders every view inline.

## Decisions

### D1. The module asks, the Host mounts
`TuiModule` gains `fullScreen?: boolean`, next to `View`. The flag belongs to the module, not the manifest: it changes how the view is drawn, not discovery or `--help`, and it needs no cache field. `launchAddonView` passes it to `mountTui({ fullScreen })`, which calls Ink with `alternateScreen` and provides a screen context. The addon never writes escape sequences.
- **Alternative:** the addon writes `\x1b[?1049h` itself. Rejected: the Host owns the terminal (REQ-TUI-07), and a crash would leave the terminal in the alternate buffer.

### D2. `useScreen()`
`useScreen()` returns `{ fullScreen, rows, columns }`. `fullScreen` comes from the mount, and the size from Ink's `useWindowSize`, so it follows resizes. Outside `mountTui` it returns `fullScreen: false`.

### D3. Transcript viewport
In full screen, `AgentChatView` renders one `Box` of `rows` height in a column. The transcript area grows (`flexGrow`), has `overflow="hidden"` and `justifyContent="flex-end"`, and contains the entries in a non-shrinking box with `marginBottom={-offset}`. The footer (prompt, permission or picker, status bar, key hints) does not shrink. `offset` counts lines scrolled up from the bottom, clamped between 0 and content height minus viewport height (both from `measureElement`). `pgup` and `pgdown` move it by the viewport height minus one line. While `offset > 0`, new output does not move the view. A status line shows `↓ novas mensagens` and `pgdown` returns to the bottom. A prototype confirmed that Ink clips and scrolls this way.
- Only the last 200 entries are rendered (shortcut: older entries are not reachable by scrolling; a virtualized list can replace it if long sessions need it).
- Inline mode keeps `<Static>`, so non-full-screen wrappers are unchanged.

### D4. Demo agent for the GIF
`packages/devin/demo/devin` is an executable Node script. It is a scripted ACP agent using `AgentSideConnection` from `@agentclientprotocol/sdk` (already a dev dependency), with message shapes taken from the recorded traffic: modes, model option, commands, a thought, an edit tool call with a diff and a permission request, then a Markdown answer. The capture environment adds the `devin` package to `MODULAR_CLI_DEV_ADDONS` and the `demo` directory to the front of `PATH` only for scenarios whose first argument is `devin`. The development directory receives `spawn: ["devin"]` without a grant (REQ-POL-04). The GIF goes to `docs/media/addons/devin.gif`. The completeness check gains a fixed list of addon demos, separate from the catalog components.

## Risks

- **A terminal without an alternate screen** (some CI terminals and old Windows consoles): Ink falls back to inline output, and the view still works because the layout uses `rows`.
- **Measuring every flush** costs one layout per redraw, which is already throttled to 30 per second (REQ-AGENT-05).
