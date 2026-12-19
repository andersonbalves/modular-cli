# Design

## Context

`mountTui` (`tui-components/src/tui/runtime/mount-tui.tsx`) renders Theme → Keymap → ErrorBoundary → TerminalProvider → view, and with `fullScreen` uses Ink's alternate screen. `useScreen()` returns the terminal size. The engine's `run-command.flow.ts` already has `commandPath` but `TuiRunRequest` does not carry it. Every view draws its own key hints. See proposal.md for motivation; this builds on `move-acp-to-addon-kit`.

## Goals / Non-Goals

**Goals:**
- One header row on every mounted view; a reserved, currently empty footer.
- `useScreen().rows` = rows the view may use, so full-screen layouts need no frame arithmetic.

**Non-Goals:**
- Any footer content or API to feed it; Host-drawn key hints; opting out of the frame.

## Decisions

1. **Pure header text** in `tui-components/src/domain/frame/frame-header.ts`: `frameHeader(addonId, commandPath, columns): string` → `addonId` plus ` › ` + `commandPath.slice(1).join(" › ")` when the path has more than one segment, cut to `columns`. The first path segment is the command prefix, so it is not repeated.
2. **Frame in `mountTui`**, not in each view: a private `HostFrame` component (not exported) renders `<Text tone="text.secondary">{header}</Text>` and the view below it; full screen, a `Box height={rows}` column with the view in a `flexGrow` box. `MountTuiOptions.commandPath?: readonly string[]` (default `[addonId]`, so existing callers and tests keep working).
3. **Body size in `TerminalProvider`**: `mountTui` passes `reservedRows: 1`; `useScreen()` returns `rows - reservedRows`. The footer adds rows here only when it gets content.
   - shortcut: the footer has no content and no code path; the first Host notice adds a `footer` slot and its rows.
4. **Engine carries the path**: `TuiRunRequest.commandPath` from `input.commandPath`; `launch-addon-view.ts` forwards it.
5. **Inline header stays in the scrollback** with the rest of the view's last frame, as Ink leaves it today; no clearing.

No new flow; the run-command pipeline only forwards one more field.

| Failure | Code | Exit | Notes |
|---|---|---|---|
| None new | — | — | A render error inside the view is still caught by `AddonErrorBoundary` (`INTERNAL/UNEXPECTED_FAILURE`, exit 1); the header is drawn outside the boundary, so a failing view never hides it. |

Lazy loading: unchanged (the frame lives in the already lazily loaded `tui-components`). Public contract: `useScreen().rows` meaning changes (unreleased, added in this PR); `MountTuiOptions.commandPath` is additive.

## Risks / Trade-offs

- [Acceptance features or tests that compare a view's first line] → run the core acceptance suite and the tui-components/showcase tests; update expectations to the header.
- [Every docs GIF changes] → re-capture all with `task docs:gifs` and review a few frames; the completeness check keeps the set whole.
- [A view sizing itself from `useWindowSize()` instead of `useScreen()` overflows by one row in full screen] → docs and skill say to use `useScreen()`; only the kit's chat is full screen today.

## Test strategy

- Unit: `frameHeader` (root, subcommand, cut), and a property: the result never exceeds `columns`.
- `mount-tui.test.tsx`: header on the first row, view below, full-screen view ends on the last row, `useScreen().rows` is one less than the terminal.
- core: `run-command.flow.test.ts` and `launch-addon-view.test.ts` forward `commandPath`.
- kit: the full-screen chat test (30 rows) expects the header row first.
- Acceptance: the existing TUI features run unchanged or with the header added; no new Gherkin (the frame is presentation).
