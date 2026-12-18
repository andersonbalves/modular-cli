# addon-execution Specification

## Purpose

Defines what an addon receives when its command runs (its context and the real ports behind it) and the safety net that keeps addon failures from crashing or misreporting the CLI.

## Requirements

### Requirement: REQ-EXEC-01 Per-addon context
Each command execution SHALL receive a context built for its source: its addon id, computed trust tier, effective permissions, and ports scoped to that addon. A headless handler SHALL receive a context that also offers `ui`; a TUI view SHALL receive the context without it. Modules SHALL receive the module context instead.

#### Scenario: Scoped identity
- **WHEN** a command of addon `skills` logs a message
- **THEN** the log record carries addon id `skills` and its trust tier

#### Scenario: ui only for handlers
- **WHEN** the same addon runs one command headless and one in TUI mode
- **THEN** the handler's context offers `ui` and the view's context does not

#### Scenario: ui loads on demand
- **WHEN** a headless handler never uses `ui`
- **THEN** the code that implements `ui` is not loaded

### Requirement: REQ-EXEC-02 Configuration port
`ConfigPort` SHALL return allowlisted environment variables only (per effective permissions), the current directory, public settings from `config.yaml`, and the addon's own section merged with its secrets. When the addon declares a config schema, the section SHALL be decoded with it, and a decoding failure SHALL fail the command with `VALIDATION/INVALID_ADDON_SETTINGS` naming the keys.

#### Scenario: Invalid addon section
- **WHEN** the `skills` section has `limit: "abc"` and its schema requires a number
- **THEN** the command fails with `VALIDATION/INVALID_ADDON_SETTINGS` naming `skills.limit`, exit 2

#### Scenario: Secret merged
- **WHEN** `skills.token` is declared `secret: true` and stored in `state/secrets.json`
- **THEN** `getAddonSettings()` includes `token`, and the value never appears in logs or telemetry attributes

### Requirement: REQ-EXEC-03 Logger port
`LoggerPort` SHALL write records to stderr only with `--verbose`, prefixed with level and addon id, and SHALL hand every record to the telemetry recorder; `critical` SHALL resolve after the record is handed over.

#### Scenario: Quiet by default
- **WHEN** an addon logs `info` without `--verbose`
- **THEN** nothing is written to stderr

### Requirement: REQ-EXEC-04 Telemetry recorder
The host SHALL record one span per command execution (addon id, trust tier, command path, mode, exit code, error category and code) as the parent of addon spans and log records, in memory, using W3C-compatible 128-bit trace and 64-bit span ids. This change SHALL NOT persist or export recorded data.

#### Scenario: Addon span parent
- **WHEN** an addon opens a span during its command
- **THEN** the recorded span's parent is the command span and both share the trace id

### Requirement: REQ-EXEC-05 Authentication port before the broker
`AuthPort` SHALL resolve `AUTH/CAPABILITY_DENIED` for every method when the addon lacks the `auth` permission. Otherwise it SHALL use the stored session: `getSession` returns the session or null; `requireSession` and `withSession` resolve `AUTH/NO_SESSION` without a session and `AUTH/INSUFFICIENT_SCOPES` with missing scopes; `fetch` injects the access token only for audience hosts and resolves `AUTH/HOST_NOT_ALLOWED` for any other host.

#### Scenario: Granted with a session
- **WHEN** an official addon with `auth` calls `requireSession()` after the user logged in
- **THEN** it resolves `Ok` with `userId`, `userName` and `scopes` from the token claims

#### Scenario: Granted but no broker
- **WHEN** an official addon with `auth` calls `requireSession()` and the user never logged in
- **THEN** it resolves `Err` `AUTH/NO_SESSION` with the hint to run `modular-cli login`

#### Scenario: Host outside the audiences
- **WHEN** an addon calls `auth.fetch("https://example.org/x")` and `example.org` is not an audience
- **THEN** it resolves `Err` `AUTH/HOST_NOT_ALLOWED` naming the host, and no request is sent

#### Scenario: Token reaches the audience host
- **WHEN** an addon calls `auth.fetch` to an audience host
- **THEN** the request carries `Authorization: Bearer <access token>` and the response is returned as `Ok` whatever its status

### Requirement: REQ-EXEC-06 Safety net
A handler or view that throws, rejects, or returns a value that is not a `Result` of `CliError` SHALL produce `INTERNAL/UNEXPECTED_FAILURE` with source set to the addon id, exit 1, a redacted message, and an immediate audit event (`addon.throw_violation` when a `CliError` was thrown, `command.unhandled_crash` otherwise).

#### Scenario: Handler throws
- **WHEN** a handler throws `new Error("secret path /home/x")`
- **THEN** with `--json` stdout is a failure envelope with `UNEXPECTED_FAILURE` and no stack, and the exit code is 1

#### Scenario: Wrong error shape
- **WHEN** a handler returns `err("boom")`
- **THEN** the outcome is `INTERNAL/UNEXPECTED_FAILURE` and the exit code is never 0

### Requirement: REQ-EXEC-07 Host-level failures
Unhandled exceptions or rejections outside addon code SHALL be reported as `INTERNAL/UNEXPECTED_FAILURE` with source `host`, honoring `--json`, and the process SHALL exit 1.

#### Scenario: Host bug in JSON mode
- **WHEN** an unhandled rejection happens in the engine during a `--json` command
- **THEN** stdout is one failure envelope with `source: "host"` and the exit code is 1
