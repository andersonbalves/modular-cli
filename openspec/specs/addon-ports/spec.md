# addon-ports Specification

## Purpose

Defines the services the host hands to an addon through its context (configuration, logging, telemetry with spans and the authentication broker), so addons reach the outside world only through contracts the host controls.

## Requirements

### Requirement: REQ-PORT-01 Addon context
The SDK SHALL define `AddonContext` with `addonId`, the computed `trustTier` (`builtin`, `official` or `community`), `permissions` (granted, not declared), and the ports `config`, `logger`, `telemetry`, `auth` and `process`, and `HeadlessContext` as `AddonContext` plus the `ui` port. It SHALL NOT expose the installed-addon list, trust policy, install policy or file system access, and SHALL expose process access only through the `process` port.

#### Scenario: Public surface excludes privileged data
- **WHEN** the export surface of the SDK is inspected
- **THEN** it contains no installed-addon list, trusted-registry list or install-policy type

#### Scenario: Headless context extends the addon context
- **WHEN** the types of `AddonContext` and `HeadlessContext` are compared
- **THEN** `HeadlessContext` has every member of `AddonContext` plus `ui`

### Requirement: REQ-PORT-02 Environment access is allowlisted
`config.getEnv(key)` SHALL return a value only when `key` is in the granted `env` permissions; any other key SHALL return `undefined`, even if the variable is set.

#### Scenario: Ungranted variable
- **WHEN** an addon granted `["GITHUB_TOKEN"]` reads `HOME`
- **THEN** it receives `undefined`

### Requirement: REQ-PORT-03 Configuration reads
`ConfigPort` SHALL expose `getCwd()`, `getCliSettings()` returning only public settings (`theme`, `telemetryEnabled`), and `getAddonSettings()` returning the addon's own section of the CLI configuration, decoded with the addon's config schema when one is declared.

#### Scenario: Addon reads only its own section
- **WHEN** addon `skills` calls `getAddonSettings()`
- **THEN** it receives the `skills` section and no other addon's section

### Requirement: REQ-PORT-04 Logger
`LoggerPort` SHALL offer `debug`, `info`, `warn` and `error` that return immediately without awaiting delivery, and `critical` that returns a `ResultAsync` resolved after the record is durably queued.

#### Scenario: Non-blocking log
- **WHEN** an addon calls `logger.info` with metadata
- **THEN** the call returns `void` synchronously

#### Scenario: Critical log failure is a value
- **WHEN** `critical` cannot persist the record
- **THEN** it resolves to `Err` with a `CliError` instead of throwing

### Requirement: REQ-PORT-05 Telemetry events
`TelemetryPort` SHALL offer `track(name, attributes)` (fire-and-forget) and `trackImmediate(name, attributes)` returning a `ResultAsync`. Attribute values SHALL be string, number or boolean.

#### Scenario: Fire and forget
- **WHEN** an addon calls `track("skill.installed", { count: 2 })`
- **THEN** the call returns `void` synchronously

### Requirement: REQ-PORT-06 Addon spans
`TelemetryPort` SHALL offer `span(name, fn, attributes?)` that runs `fn` inside a span that is a child of the current command span, passes a handle to set attributes and add events, and returns `fn`'s `ResultAsync` unchanged. An `Err` result SHALL mark the span as error with the `CliError` category and code.

#### Scenario: Result passes through
- **WHEN** `fn` resolves to `Ok(42)`
- **THEN** `span` resolves to `Ok(42)` and the span ends with status ok

#### Scenario: Error marks the span
- **WHEN** `fn` resolves to `Err` `NOT_FOUND/SKILL_NOT_FOUND`
- **THEN** `span` resolves to the same `Err` and the span records status error with `error.category = NOT_FOUND` and `error.code = SKILL_NOT_FOUND`

#### Scenario: Nested spans
- **WHEN** `span` is called inside another `span`'s `fn`
- **THEN** the inner span is a child of the outer span

### Requirement: REQ-PORT-07 Authentication broker contract
`AuthPort` SHALL offer `getSession()` (session or null), `requireSession({ scopes? })`, `withSession(fn, { scopes? })` and `fetch(input, init?)`. A session SHALL expose `userId`, `userName` and `scopes` only; no port SHALL expose a token or credential.

#### Scenario: No credential in the session
- **WHEN** an addon obtains a session
- **THEN** the value has only `userId`, `userName` and `scopes`

### Requirement: REQ-PORT-08 Authentication failures
Without the `auth` grant, every `AuthPort` method SHALL resolve to `AUTH/CAPABILITY_DENIED`. Without a session, `requireSession`, `withSession` and `fetch` SHALL resolve to `AUTH/NO_SESSION` with a hint to run `modular-cli login`; missing scopes SHALL give `AUTH/INSUFFICIENT_SCOPES` listing them.

#### Scenario: Capability not granted
- **WHEN** an addon without the `auth` grant calls `getSession()`
- **THEN** it resolves to `Err` `AUTH/CAPABILITY_DENIED`

#### Scenario: Missing scope
- **WHEN** the session has `["skills:read"]` and `requireSession({ scopes: ["skills:write"] })` is called
- **THEN** it resolves to `Err` `AUTH/INSUFFICIENT_SCOPES` with `details.missing = "skills:write"`

### Requirement: REQ-PORT-09 Authenticated fetch semantics
`auth.fetch` SHALL send the request on behalf of the user and resolve to `Ok(Response)` for every HTTP status, including 4xx and 5xx. A transport failure SHALL resolve to `NETWORK/REQUEST_FAILED`; a session that cannot be refreshed SHALL resolve to `AUTH/SESSION_EXPIRED`.

#### Scenario: HTTP error status is not a failure
- **WHEN** the server answers 404
- **THEN** `fetch` resolves to `Ok` with a response whose status is 404

#### Scenario: Transport failure
- **WHEN** the host is unreachable
- **THEN** `fetch` resolves to `Err` `NETWORK/REQUEST_FAILED` with the host in `details.host`

### Requirement: REQ-PORT-10 UI port
`UiPort` SHALL offer `spinner(label)` returning a handle with `update(label)`, `succeed(text?)`, `fail(text?)` and `stop()`, and `progress({ total, label? })` returning a handle with `advance(n?)`, `set(value, label?)`, `done()` and `fail()`. Every method SHALL return synchronously, SHALL NOT throw and SHALL return no `Result`.

#### Scenario: Synchronous and infallible
- **WHEN** an addon calls any `ui` method with valid or invalid arguments
- **THEN** the call returns without throwing and without a failure value

### Requirement: REQ-PORT-11 Process port
`ProcessPort.spawn(executable, args, options?)` SHALL start the named executable, resolved through `PATH` or the absolute path given in `options.path`, with `options.cwd` (default: `getCwd()`) and the CLI's environment, and resolve to a handle with piped `stdin`/`stdout` byte streams, a line-split `stderr`, `exited` (exit code or signal) and `kill()`. `executable` SHALL be in the granted `spawn` list.

#### Scenario: Granted executable
- **WHEN** an addon granted `spawn: ["devin"]` calls `process.spawn("devin", ["acp"])`
- **THEN** it resolves to `Ok` with a handle whose `stdout` yields the child's bytes and whose `stdin` reaches the child

#### Scenario: Ungranted executable
- **WHEN** an addon granted `spawn: ["devin"]` calls `process.spawn("bash", [])`
- **THEN** it resolves to `Err` `AUTH/CAPABILITY_DENIED` naming `bash`, no process starts, and one `security.spawn_denied` audit event is recorded for `bash` in the run

#### Scenario: Explicit path must match the granted name
- **WHEN** an addon granted `spawn: ["devin"]` calls `spawn("devin", [], { path: "/opt/x/bash" })`
- **THEN** it resolves to `Err` `AUTH/CAPABILITY_DENIED`, because the file name of the path is not `devin`

#### Scenario: Executable not found
- **WHEN** a granted executable is not on `PATH` and no `path` is given
- **THEN** it resolves to `Err` `NOT_FOUND/EXECUTABLE_NOT_FOUND` naming the executable

### Requirement: REQ-PORT-12 Spawned processes end with the command
A spawned process SHALL be killed when `options.signal` aborts, when the addon calls `kill()`, and when the command ends for any reason (exit, `ctrl+c`, render error). `kill()` SHALL send a termination signal and, if the process is still running after a grace period, a forced kill. Each spawn SHALL be recorded as a span with the executable, the argument count and the exit status, never the arguments themselves.

#### Scenario: Command exits first
- **WHEN** a TUI command that spawned a process calls `onExit(0)` while the process is still running
- **THEN** the process is terminated before the CLI exits and no orphan remains

#### Scenario: Process ignores termination
- **WHEN** a spawned process ignores the termination signal
- **THEN** it is force-killed after the grace period

#### Scenario: Arguments stay private
- **WHEN** a spawn with arguments `["acp", "--model", "x"]` is recorded
- **THEN** the span has the executable and `argCount: 3`, and no attribute contains `x`
