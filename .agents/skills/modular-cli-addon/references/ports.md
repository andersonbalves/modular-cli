# AddonContext ports

Spec: [addon-ports](../../../../openspec/specs/addon-ports/spec.md), [addon-execution](../../../../openspec/specs/addon-execution/spec.md). `context` carries `addonId`, `trustTier`, `permissions` (granted), `config`, `logger`, `telemetry`, `auth` and `process` (REQ-PORT-01, REQ-PORT-11). A headless handler gets a `HeadlessContext`, which adds `ui` (spinner and progress on stderr, see [errors-and-output.md](errors-and-output.md#waiting-contextui-req-port-10-req-pres-06-to-09)); a TUI view gets the plain `AddonContext`.

There is no port for the file system, the installed-addon list or the policy. Never import `node:child_process` in `src/`: the `addons-spawn-through-port` gate (`pnpm run boundaries`) rejects it.

## config (REQ-PORT-02, 03, REQ-EXEC-02)

- `getEnv(key)`: only granted names; anything else is `undefined`. Use it instead of `process.env`.
- `getCwd()`, `getCliSettings()` (`theme`, `telemetryEnabled`).
- `getAddonSettings<T>()`: the section of `config.yaml` keyed by the addon id, merged with secrets. The type parameter is a cast: decode the value unless `loadConfigSchema` is declared, in which case the host decodes it and fails with `VALIDATION/INVALID_ADDON_SETTINGS`.
- A config field with `secret: true` is stored outside `config.yaml`.
- Users write settings with `modular-cli config addon <id> set <key> <value>`.

## logger (REQ-PORT-04, REQ-EXEC-03)

`debug`, `info`, `warn`, `error` are fire-and-forget; `critical` returns `ResultAsync`. Records reach stderr only with `--verbose`.

## telemetry (REQ-PORT-05, 06)

`track(name, attributes)`, `trackImmediate(...)` and `span(name, (handle) => resultAsync, attributes?)`, which returns the callback's result unchanged and marks the span with category and code on `Err`. The host already records one span per command. Never put secrets or personal data in attributes or log metadata.

## auth (REQ-PORT-07, 08, 09, REQ-EXEC-05)

`getSession()`, `requireSession({ scopes })`, `withSession(fn, { scopes })`, `fetch(url, init)`. An addon never sees a token.

`auth.fetch` returns `Ok(Response)` for **every** HTTP status: check `response.ok` yourself, and decode the body as `unknown`.

| Failure | When |
|---|---|
| `AUTH/CAPABILITY_DENIED` | no `auth` permission |
| `AUTH/NO_SESSION` | user has not run `modular-cli login` |
| `AUTH/INSUFFICIENT_SCOPES` | session lacks a required scope |
| `AUTH/SESSION_EXPIRED` | session cannot be refreshed |
| `AUTH/HOST_NOT_ALLOWED` | host is not in the policy's `audiences` |
| `NETWORK/REQUEST_FAILED` | transport failure |

For unauthenticated HTTP, the global `fetch` in `adapters/outbound/` is available; map its rejection to `cliError.network`.

## process (REQ-PORT-11, 12, ADR 0022)

`context.process.spawn(executable, args, { path?, cwd?, signal? })` returns `ResultAsync<ProcessHandle, CliError>`. The handle has `stdout` (`AsyncIterable<Uint8Array>`), `stderrLines` (`AsyncIterable<string>`), `write(bytes)`, `end()`, `exited` (a promise of the exit code and signal) and `kill()`. It has no pid. The host runs no shell, resolves `PATH` itself and kills what is still running when the command ends.

`executable` must be a name listed in `permissions.spawn` and granted. A `path` (for example from a `binaryPath` setting) must end in that same name.

| Failure | When |
|---|---|
| `AUTH/CAPABILITY_DENIED` | the name is not granted, or `path` has another file name |
| `NOT_FOUND/EXECUTABLE_NOT_FOUND` | not on `PATH` or at `path`; add an install hint for your tool |

In tests, `createTestContext({ process: handler })` from `@modular-cli/sdk/testing` scripts the child.

## Wrapping an ACP agent (ADR 0023)

The example library `@modular-cli/acp-kit` (`app/addons-examples/packages/acp-kit`, not part of the public API: declare it in the addon's `dependencies`, or copy and adapt it) renders a whole agent chat. The API never holds protocol or layout code: write your own client on the process port and the generic components when the kit does not fit (ADR 0024). In a view, use `<AgentChatView process={context.process} agentName start={{ executable, args, path? }} cwd client open initialPrompt? extension? onDone />`. `open` is `{ kind: "new" }` (the default), `{ kind: "continue" }`, `{ kind: "pick" }` or `{ kind: "load", sessionId }`. The optional `extension` adds vendor features: `onExtNotification`, `onExtRequest`, and `mentions: { search(query, signal), encode(item) }` for `@` completion. Return `{ View, fullScreen: true }` from `loadTui` so the chat owns the terminal: prompt and status pinned at the bottom, transcript scrolled with `pgup`/`pgdown`. `packages/devin` is the worked example; `demo/devin` there is a scripted agent for recordings. Its `test/fake-agent.ts` is a scripted ACP agent for view tests.
