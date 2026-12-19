# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-PORT-01 Addon context
The SDK SHALL define `AddonContext` with `addonId`, the computed `trustTier` (`builtin`, `official` or `community`), `permissions` (granted, not declared), and the ports `config`, `logger`, `telemetry`, `auth` and `process`, and `HeadlessContext` as `AddonContext` plus the `ui` port. It SHALL NOT expose the installed-addon list, trust policy, install policy or file system access, and SHALL expose process access only through the `process` port.

#### Scenario: Public surface excludes privileged data
- **WHEN** the export surface of the SDK is inspected
- **THEN** it contains no installed-addon list, trusted-registry list or install-policy type

#### Scenario: Headless context extends the addon context
- **WHEN** the types of `AddonContext` and `HeadlessContext` are compared
- **THEN** `HeadlessContext` has every member of `AddonContext` plus `ui`

## ADDED Requirements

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
