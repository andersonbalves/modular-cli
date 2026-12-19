# Design

## Context

See proposal.md (Why). Facts that shape the approach:

- `devin acp` (3000.17.x) answers `initialize` with protocol version 1, `loadSession`, session `list`/`delete`/`close`, an `authMethods` list (`devin-browser`) and about twenty `cognition.ai/*` flags in `_meta`, among them `mentionTypes`, `midTurnPrompts`, `userShellCommand` and `editableCommands`. Before answering, it emits `_cognition.ai/output` and `_cognition.ai/mcp/serversChanged` notifications. None of the extensions is publicly documented.
- Devin's own TUI is itself an ACP client of a `devin acp` child, so every visible behavior travels through ACP or these extensions.
- Addon views already exist (`loadTui` only resolves to TUI, REQ-ADDON-05/06). `mountTui` wraps views in `KeymapProvider` without `onBack`, so `esc` does nothing in an addon view today, and views cannot register it (REQ-TUI-04).
- Addons get effects only from ports (REQ-PORT-01), but nothing enforces it. The policy has no process capability. `MODULAR_CLI_DEV_ADDONS` directories are `community` with no grants. The catalog is empty, so every example addon is `community`.
- `@modular-cli/sdk` compiles with `lib: es2024` and `types: []`: its contract cannot mention Node or DOM stream types.
- `tui-components` has a single-line `TextInput` and no markdown or diff rendering. The showcase fails its completeness test for any new export without a catalog entry (REQ-SHOW-03).

## Goals / Non-Goals

**Goals:**
- One generic ACP client that a second wrapper (Claude Code, Codex) reuses by writing only a manifest and an extension object.
- A pure transcript core that can be tested from recorded Devin traffic.
- Security parity: a wrapper starts only the executables the user granted, and the processes die with the command.

**Non-Goals (design level):**
- No ACP server mode, no client `fs`/`terminal` capabilities, no multi-session tabs in one view.
- No generic "extension plugin" API in `agent-client` beyond the hooks Devin needs now (notification handler, mention provider, mid-turn and shell senders).

## Decisions

### D1. Process port in the SDK, adapter in the engine
`ProcessPort.spawn(executable, args, { path?, cwd?, signal? }) → ResultAsync<ProcessHandle, CliError>`, with `ProcessHandle = { stdout: AsyncIterable<Uint8Array>; stderrLines: AsyncIterable<string>; write(bytes): Promise<void>; end(): void; exited: Promise<ProcessExit>; kill(): void }`.
- **Why these types:** `AsyncIterable` and `Uint8Array` are in ES2024, so the SDK stays free of Node and DOM types. `agent-client` adapts them to the Web streams that `@agentclientprotocol/sdk`'s `ndJsonStream` expects.
- **Engine:** `adapters/outbound/process/` wraps `node:child_process.spawn` (no shell, `windowsHide`), resolves `PATH` itself (honouring `PATHEXT` on Windows), and keeps a per-run registry. When the command finishes, the registry sends `SIGTERM`, waits 2 s, then `SIGKILL`. The authorization check (granted list, matching file name of an explicit `path`, one `security.spawn_denied` audit event per executable per run) is a pure function in `domain/permissions/`.
- **Alternatives:** `node:child_process` inside the addon (rejected by the user: breaks the ports rule and escapes the policy). A generic `exec` returning the full output (rejected: ACP needs a long-lived bidirectional stream).

### D2. `spawn` as a list of executable names, consent like `env`
`spawn` mirrors `env`: names in the manifest, ceilings with `"*"`, grants in `state/addons.json` (`grants.spawn`, absent means `[]`, so old state files decode unchanged), `--grant-spawn` in headless install and update, and a toggle in the TUI consent screen. The community ceiling becomes `spawn: ["*"]`, so the grant is what limits community addons. Development directories receive declared ∩ community ceiling without a grant (never `auth`): naming a directory in `MODULAR_CLI_DEV_ADDONS` is the developer's own consent. Without this, the wrapper could not be developed at all.
- **Alternative:** a boolean `spawn`. Rejected: it would let any granted addon start any binary, including a shell.
- **Limit:** a name is not a hash. A malicious `devin` earlier on `PATH` would be started. This is the same trust the user already gives `PATH`, and it is recorded in the ADR.

### D3. Three packages
| Package | Project | Contains | Depends on |
|---|---|---|---|
| `@modular-cli/tui-components` | app/api | `PromptInput`, `Markdown`, `DiffView`, `Collapsible`, `useBackHandler` | sdk, ui-core, `marked`, `diff` |
| `@modular-cli/agent-client` (new) | app/api | ACP connection, session controller, transcript core, `AgentChatView` | sdk, tui-components, `@agentclientprotocol/sdk` (peers: react, ink) |
| `@modular-cli/addon-devin` | app/addons-examples | manifest, `DevinView`, Devin extension object | sdk, tui-components, agent-client |

`ToolCallCard`, `PermissionPrompt` and the transcript live in `agent-client`: they encode ACP shapes and are not generic. The new package joins `LINKED_PACKAGES` (dev-link), the `dev:sync-api` loop, TypeDoc and the contract smoke. The Host resolves only `sdk`, `tui-components`, `react` and `ink` to its own copies (REQ-DISC-*), so `agent-client` is a regular dependency of the addon and is bundled in the addon's install. It is not a Host-provided peer.
- **Alternative:** everything inside the addon (rejected by the user).

### D4. `esc` through a back-handler stack
`useBackHandler(handler, active)` pushes onto a stack in `KeymapProvider`, and `esc` calls the top active handler. `mountTui` gives the provider an `onBack` that dispatches to the stack. With an empty stack, nothing happens, which matches today's behavior. `PromptInput` pushes a handler only while its completion list is open, so `esc` closes the list first (REQ-TUI-12). `ctrl+c` is unchanged: abort signal, then exit 130.
- **Alternative:** freeing `esc` from the reserved list. Rejected: it breaks REQ-TUI-04 for every addon.

### D5. Transcript as a pure reducer, rendering through Ink `Static`
`reduceTranscript(state, event) → state` lives in `agent-client/src/domain/transcript/`. Events are the decoded `session/update` variants plus client events (user prompt, turn started or ended, permission asked or answered, agent exited). Entries carry a stable id and a `finished` flag. The view renders finished entries inside Ink `<Static>` (written once, never redrawn) and only the live tail in the dynamic region. Incoming updates go to a ref, and a 33 ms timer flushes them into React state (≤ 30 redraws per second, REQ-AGENT-05).

### D6. Decoding at the boundary
`@agentclientprotocol/sdk` validates messages with its published zod schemas. Zod implements Standard Schema, so the project's `decode` helper applies. Anything that fails decoding becomes an `ignored` event, logged at debug with the method name only (REQ-AGENT-12). All text goes through `ui-core` `sanitize` before rendering. `agent-client` reaches `sanitize` through `tui-components`' `Text` and `Markdown`, never by importing `ui-core` (REQ-GATE-06).

### D7. Wrapper extension object
`AgentChatView` takes `{ agentName, start: { executable, args, path? }, extension? }`. `extension` may provide `onExtNotification(method, params)`, `onExtRequest`, and `mentions: { search(query, signal), encode(item) }` (`encode` picks rewritten text or a resource link); `sendMidTurn(text)` and `runShell(command)` were deferred with REQ-DEVIN-06..08 (issue #32). Without an extension, the client is plain ACP. Devin's object lives in the addon and is built from the `_meta` of `initialize`. A flag that is absent disables its feature.

### D8. Discovery before the Devin-specific specs are coded
Task group 1 records real traffic between Devin's TUI and its `devin acp` child to `app/addons-examples/packages/devin/fixtures/traffic/*.jsonl`, sanitized of paths, tokens and prompt text, and documents each extension in `app/addons-examples/packages/devin/docs/acp-extensions.md`. The methods to try, in order:
1. Devin's own logs at `--verbosity 3` (`~/.local/share/devin/cli/logs`).
2. A PATH shim, if the REPL starts the child by name.
3. `strace -f -e trace=read,write -s 1048576` on the REPL (`strace` is not installed today; it needs `sudo apt install strace`).
4. Probing `devin acp` directly with candidate methods derived from the capability names.

If a Devin-specific requirement (REQ-DEVIN-04, 05) turns out not to be reachable through ACP, stop and reconcile the delta with the user before coding it.

### D9. Library versions (checked in task 1.3)
- `@agentclientprotocol/sdk` is pinned to **1.9.0**: 2.x (latest 2.15.0) no longer exports `ClientSideConnection`, only `ClientApp`/`AgentApp`. 1.9.0 exports `ClientSideConnection`, `AgentSideConnection`, `ndJsonStream`, `RequestError`, and the client handler has optional `extMethod` and `extNotification` hooks; `ClientSideConnection` has `extMethod`, `extNotification`, `setSessionConfigOption`, `loadSession`, `listSessions`, `cancel`. It has `zod` as a peer dependency (`^3.25 || ^4`) and ships JSON schemas under `./schema/schema.json`, not zod schemas: decode incoming updates with the repo's own `@standard-schema` decoders (D6), not with SDK exports. Revisit 2.x in a later change.
- `marked` 18.4.2 (`Lexer.lex`) and `diff` 9.0.0 (`structuredPatch`) exist as assumed.

## Flow-First FCIS design

### Pipeline: chat session (`agent-client`, `application/session/flows/agent-session/agent-session.flow.mmd`)

```mermaid
flowchart TD
    I["Wrapper config + command input"] --> S["E: process.spawn(executable, args)"]
    S -->|denied| F1["F: AUTH/CAPABILITY_DENIED"]
    S -->|missing| F2["F: NOT_FOUND/EXECUTABLE_NOT_FOUND"]
    S --> H["E: initialize (timeout)"]
    H -->|exit before answer| F3["F: INTERNAL/AGENT_START_FAILED"]
    H -->|timeout| F4["F: NETWORK/AGENT_TIMEOUT"]
    H --> V{"D: protocol version == 1"}
    V -->|no| F5["F: VALIDATION/AGENT_INCOMPATIBLE"]
    V -->|yes| O{"D: new / load / continue / pick"}
    O -->|load unsupported| F6["F: VALIDATION/AGENT_UNSUPPORTED"]
    O --> N["E: session/new or session/load"]
    N -->|auth required| A["E: authenticate(method chosen by user)"]
    A -->|fails| F7["F: AUTH/AGENT_AUTH_FAILED"]
    A --> N
    N -->|load fails| F8["F: NOT_FOUND/AGENT_SESSION_NOT_FOUND"]
    N --> L["P: reduceTranscript(updates)"]
    L --> P["E: session/prompt (text + resource links)"]
    P --> L
    P -->|esc| C["E: session/cancel"]
    L -->|permission request| Q["P: enqueue request"] --> R["E: answer selected option"]
    L -->|process exits| F9["F: INTERNAL/AGENT_EXITED (offer restart)"]
```

### Pipeline: spawn (`engine`, `application/process/flows/spawn-process/spawn-process.flow.mmd`)

```mermaid
flowchart TD
    I["addonId, granted spawn, executable, path?, args"] --> Z{"D: authorizeSpawn"}
    Z -->|not granted / name mismatch| F1["F: AUTH/CAPABILITY_DENIED + audit once"]
    Z --> R["E: resolve on PATH or stat path"]
    R -->|absent| F2["F: NOT_FOUND/EXECUTABLE_NOT_FOUND"]
    R --> S["E: child_process.spawn (no shell)"]
    S --> T["E: register in run registry + span"]
    T --> H["handle"]
    H -->|signal / kill / command end| K["E: SIGTERM, 2s, SIGKILL"]
```

### Data and types

| Type | Package/layer | Kind | Invariant |
|---|---|---|---|
| `ExecutableName` | sdk/domain/manifest | branded string | `^[A-Za-z0-9][A-Za-z0-9._-]*$` |
| `ProcessHandle`, `ProcessExit` | sdk/domain/ports | port types | `exit` is `{ code }` or `{ signal }` |
| `TranscriptEntry` | agent-client/domain/transcript | sum type | `user`, `agent`, `thought`, `toolCall`, `plan`, `notice`; unique `id` |
| `ToolCallStatus` | agent-client/domain/transcript | sum type | `pending`, `in_progress`, `completed`, `failed` |
| `SessionPhase` | agent-client/domain/session | sum type | `starting → authenticating? → ready ⇄ turn → exited`; `turn → cancelling → ready` |
| `PermissionQueue` | agent-client/domain/session | FIFO | at most one visible request |
| `PromptBuffer` | tui-components/domain/prompt | record | `0 ≤ cursor ≤ text.length` |
| `MentionSpan` | agent-client/domain/mentions | record | its label still matches the text, or it is dropped |

### Core (pure)

| Function | Package | Requirements |
|---|---|---|
| `validateSpawnList`, extension of `validateManifest` | sdk/domain/manifest | REQ-ADDON-08 |
| `authorizeSpawn(granted, executable, path?)` | engine/domain/permissions | REQ-PORT-11 |
| `effectivePermissions` (+ spawn, + local origin) | engine/domain/policy | REQ-POL-04, REQ-POL-06 |
| `reducePrompt(buffer, key)`, `completionState` | tui-components/domain/prompt | REQ-TUI-11, REQ-TUI-12 |
| `markdownLines(tokens, width, theme)` | tui-components/domain/markdown | REQ-TUI-13 |
| `diffHunks(old, new, context)` | tui-components/domain/diff | REQ-TUI-14 |
| `reduceTranscript(state, event)` | agent-client/domain/transcript | REQ-AGENT-04 |
| `nextPhase(phase, event)`, `PermissionQueue` ops | agent-client/domain/session | REQ-AGENT-06/07/08 |
| `encodeMentions(text, spans, encoder)` | agent-client/domain/mentions | REQ-AGENT-10 |
| `turnTelemetry(entries, stopReason, ms)` | agent-client/domain/telemetry | REQ-AGENT-13 |
| `matchMentions(entries, query)`, `toDevinMention(cwd, path)` | addon-devin/domain | REQ-DEVIN-04 |

### Shell (effects)

| Step | Where | Failure mapping |
|---|---|---|
| spawn, kill, registry | engine/adapters/outbound/process | see failure contract |
| ACP connection (`ClientSideConnection` over the handle) | agent-client/adapters/outbound/acp | decode failure → ignored + debug log |
| session controller (calls, timers, throttled flush) | agent-client/application/session | protocol errors → codes below |
| `AgentChatView`, `ToolCallCard`, `PermissionPrompt`, `StatusBar` | agent-client/tui | render errors → AddonErrorBoundary |
| Devin extension calls (`_cognition.ai/*`) | addon-devin/adapters/outbound | failure → feature degrades (REQ-DEVIN-05) |
| install consent `--grant-spawn` | modules/addon-manager + engine install flow | missing consent → `AUTH/CONSENT_REQUIRED` |

### Failure contract

| Condition | CliError | Exit | Shown as |
|---|---|---|---|
| executable not granted / path name mismatch | `AUTH/CAPABILITY_DENIED` | 3 | error panel naming the executable |
| executable missing | `NOT_FOUND/EXECUTABLE_NOT_FOUND` | 4 | panel + install hint (Devin) |
| agent exits before `initialize` | `INTERNAL/AGENT_START_FAILED` | 1 | panel + last stderr lines |
| no `initialize` answer in 30 s | `NETWORK/AGENT_TIMEOUT` | 6 | panel |
| protocol version ≠ 1 | `VALIDATION/AGENT_INCOMPATIBLE` | 2 | panel with both versions |
| capability absent (load, list) | `VALIDATION/AGENT_UNSUPPORTED` | 2 | panel |
| `authenticate` fails | `AUTH/AGENT_AUTH_FAILED` | — (stays open) | alert, pick again |
| `session/load` fails | `NOT_FOUND/AGENT_SESSION_NOT_FOUND` | — (picker) | alert + picker |
| agent exits mid-session | `INTERNAL/AGENT_EXITED` | 1 if the user quits | alert + restart option |
| `ctrl+c` | `CANCELLED/OPERATION_CANCELLED` | 130 | — |
| `devin --continue --resume` | `VALIDATION/INVALID_ARGUMENT` | 2 | usage error |
| outside a terminal | `VALIDATION/TUI_REQUIRED` (existing) | 2 | stderr / envelope |

New codes join `ERROR_CATALOG` in the SDK, with PT-BR messages and hints. There is no `--json` path for the chat (view-only), so the envelope does not change.

### Consistency

- No CLI-home writes except install grants, which go through the existing staged transaction (REQ-INST-04). No new lock.
- Two CLI processes can each run a Devin chat. Devin's daemon owns session storage, so concurrent writes are Devin's concern.
- Idempotency: `session/cancel` is sent at most once per turn (a phase guard). The kill sequence is safe to repeat.

### Lazy loading

The manifest imports nothing. `loadTui` imports `DevinView`, which imports `agent-client`, `@agentclientprotocol/sdk`, `marked` and `diff` only when `devin` runs. `--help` and boot cost do not change (the bench gate guards this).

### Test strategy

| Requirement | Unit | Property | Integration / contract | Acceptance (PT-BR) |
|---|---|---|---|---|
| REQ-ADDON-08 | spawn list validation | any valid name list round-trips | — | — |
| REQ-PORT-11/12 | `authorizeSpawn` | — | engine adapter with `node -e` children: grant, deny, missing, kill on end, SIGKILL fallback | `@REQ-PORT-11 @REQ-PORT-12` fixture addon granted `node` |
| REQ-POL-04/06 | effective spawn, local origin | monotonic incl. spawn | policy validation | `@REQ-POL-04` dev directory receives spawn |
| REQ-INST-07 | consent preview | — | install with `--grant-spawn` (temp home, Verdaccio) | `@REQ-INST-07` in `consentimento.feature` |
| REQ-TKIT-03/11 | fake process | — | — | — |
| REQ-TUI-04 | back stack | — | KeymapProvider + nested handlers | — |
| REQ-TUI-11..15 | `reducePrompt`, `markdownLines`, `diffHunks` | prompt invariant, markdown width, diff round trip | ink-testing-library renders | — |
| REQ-AGENT-01..13 | reducer, phases, queue, mentions, telemetry | reducer determinism, chunk-split invariance | fake agent (`AgentSideConnection` from the ACP SDK on the testing kit's scripted process) for each scenario | — |
| REQ-DEVIN-01..08 | `devinFeatures`, option conflicts | — | `.contract.test` replaying recorded traffic into the reducer; `verifyAddon` | `@REQ-DEVIN-02` `CI=true devin` gives `TUI_REQUIRED` |
| REQ-GATE-06/21 | — | — | boundary gate fixtures | — |

A real-Devin smoke test (`task devin:smoke`, opt-in, not in CI because it needs login and credits) runs one prompt and checks that the transcript ends in `end_turn`.

### Exceptions to architecture rules

- `agent-client` is a library with a `tui/` layer and an outbound adapter, but no `bootstrap/`: the addon composes it. Layer rules apply unchanged.
- `AgentChatView` keeps the session controller in a React hook (`useAgentSession`) so that its effects run inside the component lifetime. The controller's logic stays in pure `nextPhase` and `reduceTranscript`, and the hook only wires effects.

## Risks / Trade-offs

- **Undocumented extensions change between Devin releases** → Recorded-traffic contract tests pin what was verified; unknown or failing extensions degrade (REQ-DEVIN-05). The README records the Devin version that was tested.
- **Discovery may show that a feature is not ACP-visible** → Stop and reconcile the delta (D8) before coding it.
- **Ink redraw cost on long sessions** → `Static` for finished entries plus a 30 fps flush. The integration test measures redraw count.
- **A name-based spawn grant trusts `PATH`** → Documented in the ADR; `binaryPath` lets users pin a file.
- **Public contract growth (SDK, tui-components)** → Changes are additive; the contract smoke and `verifyAddon` cover existing example addons unchanged.
- **Dev directories gain env and spawn without a grant** → Limited to the community ceiling, never `auth`, and only when the policy allows community addons. The ADR records the reasoning.
- **Terminal support for `shift+enter`** → `alt+enter` and `ctrl+j` always work. The key hint shows them.

## Migration Plan

1. The SDK and tui-components release additive versions (`0.1.x`), and the Host ships the process adapter and policy with `spawn`.
2. Old `state/addons.json` and manifest cache entries decode with `spawn: []`. No migration step is needed.
3. The `devin` example addon drops `devin sessions list` and `baseUrl` (README notes it). Rollback means reverting the addon package; the Host changes stay compatible.

## Open Questions

- The exact wire format of mid-turn prompts, shell commands and the mention search. Discovery (2026-12 capture, Devin 3000.17.20) answered them: mentions are local file/dir search sent as `@<absolute path>` text (REQ-DEVIN-04 reduced, other mention types deferred); mid-turn is a second `session/prompt`; shell is `session/prompt` with `_meta."cognition.ai/userShellCommand": true`. Decided in 7.1 (2026-12-19): the addon lists names (never contents) under the cwd with `node:fs` in its own outbound adapter (`adapters/outbound/local-entries.ts`), breadth first, without `.git` and `node_modules`, at most 5000 entries; no new permission, because the SDK has no file system permission and REQ-PORT-01 constrains the context, not the addon's shell. Recorded in ADR 0023.
- Whether Devin exposes the model as a config option or only through `_meta` defaults. REQ-AGENT-09 covers both through the option or a mode.
