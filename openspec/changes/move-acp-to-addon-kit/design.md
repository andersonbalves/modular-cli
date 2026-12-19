# Design

## Context

`@modular-cli/agent-client` (`app/api/packages/agent-client`, about 2,400 lines) holds the ACP connection adapter, the session flow, the transcript reducer, mentions, telemetry, the chat view, its cards and the transcript viewport. Only `@modular-cli/addon-devin` uses it. Package kinds and allowed dependencies are declared identically in the three `boundaries.config.ts` files, which have an `agent-client` kind. The dev link (`scripts/dev-link.ts`) and `api:publish:dev` list it among the API packages; the docs reference generator documents it. See proposal.md for why it moves.

## Goals / Non-Goals

**Goals:**
- Move the code without changing behavior: same files, layers, tests and REQ-AGENT IDs.
- Keep only generic pieces in the API: `ScrollView` joins `tui-components`; the process port and spawn permission stay.

**Non-Goals:**
- Redesigning the kit's API, splitting it further, or making it a stable contract.
- The Host frame and the body height (`add-host-frame`).

## Decisions

1. **An example library, not inside the Devin addon.** `app/addons-examples/packages/acp-kit`, published as `@modular-cli/acp-kit` by `examples:publish:dev` (the script already publishes every non-private package under `packages/`). It shows how a team shares code among its own addons without asking the API for it. Alternative: put the code inside `devin` — fewer packages, but a second ACP addon would copy it; the user chose the separate package.
2. **Addon-owned dependency, not a shared package.** The kit is a regular `dependency` of the addon. Its `react`, `ink`, `sdk` and `tui-components` imports resolve to the Host copies through the transitive guard of the shared-instance hooks (REQ-DISC-09), already in place since the invalid-hook fix; `SHARED_PACKAGES` does not change. During apply the guard was extended: a dependency that resolves outside `node_modules` (a workspace link, as `devin` → `acp-kit` in development) is guarded by the directory of its nearest `package.json`. The kit declares those four as `peerDependencies` (plus `devDependencies` for its own tests), like an addon.
3. **Boundary kind `acp-kit`.** In each `boundaries.config.ts`, replace the `agent-client` named entry with `@modular-cli/acp-kit: ["sdk", "tui-components"]`, and `ADDON_ALLOWED` with `["sdk", "tui-components", "acp-kit"]`. The `child_process` scan (`scripts/boundaries.ts`) keeps covering it by kind. The kit has no `modular-cli` manifest, so the manifest checks do not apply to it.
4. **`ScrollView` in `tui-components`.** `TranscriptViewport` and `transcript-viewport.state.ts` are already generic (no ACP types). They move to `tui-components/src/tui/layout/ScrollView.tsx` and `src/domain/scroll/scroll.state.ts` (pure reducer, purity guard applies), with the line text "↓ conteúdo novo (pgdown)". Props: `active`, `children`. Alternative: keep it in the kit — every chat-like addon would need its own, and Ink has no scroll area.
5. **Spec IDs stay.** The `agent-client` capability keeps its name (it describes the ACP client behavior, wherever it lives) and its REQ-AGENT IDs, so moved tests keep their evidence links. REQ-AGENT-14 now cites REQ-TUI-17/18 through the code only.
6. **ADR 0024** records "API supplies capabilities and generic components; protocols and layouts live in addons or example libraries", superseding ADR 0023's package decision (0023 keeps its ACP-wrapper rationale).

No new flow: this is a move. The session pipeline and its `agent-session.flow.mmd` move unchanged.

| Failure | Code | Exit | Notes |
|---|---|---|---|
| Unchanged | — | — | The kit reports the same `CliError`s as before; no code or message changes. |

Lazy loading: unchanged. The kit loads only when the Devin view loads.

## Risks / Trade-offs

- [The kit's dev versions are not in the registry yet] → publish the examples with `examples:publish:dev` before installing Devin from the registry; inside the examples workspace Devin uses `workspace:^`.
- [Two copies of `tui-components` if the kit bundled its own] → it is a peer dependency and the transitive guard maps it to the Host copy; the existing shared-instance test covers a transitive package (its fixture name changes to `acp-kit`).
- [In development (`MODULAR_CLI_DEV_ADDONS`) the workspace link resolves the kit to `packages/acp-kit`, outside the Devin directory the hooks guard] → task 3.4 runs Devin from the dev addons and checks there is no invalid-hook error; if the guard misses it, the guarded roots gain the real path of each dev addon's workspace dependencies.
- [Docs reference loses the agent-client pages] → the `agentes-acp` guide documents the kit with examples; the kit is not a contract, so it gets no generated reference.

## Migration Plan

Same PR #33. `task dev:unlink` before the lockfile commits; `task dev:sync-api` after removing the package (it republishes `sdk`, `ui-core`, `tui-components`). Rollback is reverting the commits; nothing released depends on `agent-client`.

## Test strategy

- Moved tests run unchanged in `app/addons-examples` (unit, `.int`, contract and fake-agent tests of the kit and of Devin).
- `ScrollView`: unit tests for the reducer (page limits, growth while scrolled up, own-height change) and `.int` render tests for the scenarios of REQ-TUI-17/18.
- Boundaries gate tests in the three projects: `acp-kit` importing `ui-core` fails; an addon importing `acp-kit` passes; `child_process` in `acp-kit` fails.
- Acceptance: none new (no Host behavior changes); the docs GIF of Devin is re-captured to show it still works.
