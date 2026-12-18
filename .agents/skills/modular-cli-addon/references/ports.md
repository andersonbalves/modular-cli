# AddonContext ports

Spec: [addon-ports](../../../../openspec/specs/addon-ports/spec.md), [addon-execution](../../../../openspec/specs/addon-execution/spec.md). `context` carries `addonId`, `trustTier`, `permissions` (granted), `config`, `logger`, `telemetry`, `auth` (REQ-PORT-01). A headless handler gets a `HeadlessContext`, which adds `ui` (spinner and progress on stderr, see [errors-and-output.md](errors-and-output.md#waiting-contextui-req-port-10-req-pres-06-to-09)); a TUI view gets the plain `AddonContext`.

There is no port for the file system, subprocesses, the installed-addon list or the policy.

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
