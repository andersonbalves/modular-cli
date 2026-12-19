# addon-testing-kit Specification

## Purpose

Lets addon authors test their commands deterministically without the engine, with faked ports, captured logs, events and spans, and simulated grants, sessions and HTTP responses.

## Requirements

### Requirement: REQ-TKIT-01 Testing entry point
The SDK SHALL expose the testing kit only from the `@modular-cli/sdk/testing` entry point. The main entry point SHALL NOT export or load any testing helper.

#### Scenario: Main entry has no test helpers
- **WHEN** the main entry point's exports are listed
- **THEN** no testing helper is among them

### Requirement: REQ-TKIT-02 Test context with defaults
`createTestContext(options?)` SHALL return a headless context (`AddonContext` plus `ui`) with every port faked and documented defaults: addon id `test-addon`, trust tier `official`, an authenticated session, cwd `/workspace`, and only the env variables passed in options, all granted. The fake `ui` SHALL record every spinner and progress event in call order and write nothing.

#### Scenario: Defaults
- **WHEN** a test calls `createTestContext()` without options
- **THEN** `addonId` is `test-addon` and `auth.getSession()` resolves to a session

#### Scenario: ui recorded
- **WHEN** a handler advances a progress of total 4 twice and calls `done`
- **THEN** the captures list the start, two advances and the end with their values

### Requirement: REQ-TKIT-03 Simulated grants and sessions
The options SHALL let a test set the session to `null`, restrict the granted permissions (including `spawn`), and set session scopes, so that every failure in REQ-PORT-08 and REQ-PORT-11 can be reproduced.

#### Scenario: Denied capability
- **WHEN** the context is created with `grantedPermissions: { auth: false }`
- **THEN** `auth.getSession()` resolves to `Err` `AUTH/CAPABILITY_DENIED`

#### Scenario: Unauthenticated
- **WHEN** the context is created with `session: null`
- **THEN** `auth.requireSession()` resolves to `Err` `AUTH/NO_SESSION`

#### Scenario: Denied spawn
- **WHEN** the context is created with `grantedPermissions: { spawn: [] }` and the addon calls `process.spawn("devin", [])`
- **THEN** it resolves to `Err` `AUTH/CAPABILITY_DENIED`

### Requirement: REQ-TKIT-04 Simulated HTTP
The options SHALL accept an HTTP handler that receives each `auth.fetch` request and returns a response or a transport failure. Without a handler, `auth.fetch` SHALL resolve to `NETWORK/REQUEST_FAILED` and no real network request SHALL be made.

#### Scenario: Stubbed response
- **WHEN** the handler returns status 200 with a JSON body
- **THEN** `auth.fetch` resolves to `Ok` with that response, and the request is recorded with its URL and method

#### Scenario: No handler
- **WHEN** a command calls `auth.fetch` and no handler is set
- **THEN** it resolves to `Err` `NETWORK/REQUEST_FAILED`

### Requirement: REQ-TKIT-05 Captures
The test context SHALL record every log call (level, delivery, message, metadata), telemetry event (name, delivery, attributes) and span (name, parent, attributes, events, status, error code) in call order.

#### Scenario: Span tree captured
- **WHEN** a command opens span `a` and, inside it, span `b` that fails with `NOT_FOUND/X`
- **THEN** the captures list `a` and `b` with `b.parent = a` and `b.status = error`, `b.errorCode = X`

### Requirement: REQ-TKIT-06 Running a command
The kit SHALL offer a runner that takes a command definition, a test context and raw input, calls its `loadHeadless`, runs the handler and returns the outcome as a `Result`. A handler that throws or rejects SHALL be reported as `INTERNAL/UNEXPECTED_FAILURE`, matching the host's safety net.

#### Scenario: Throwing handler
- **WHEN** a handler throws `new Error("boom")`
- **THEN** the runner resolves to `Err` `INTERNAL/UNEXPECTED_FAILURE` with the thrown value as `cause`

### Requirement: REQ-TKIT-07 Deterministic
The kit SHALL NOT read the real clock, random sources, environment, file system or network. Identifiers and timestamps in captures SHALL come from counters or values supplied in options.

#### Scenario: Same test, same captures
- **WHEN** the same command runs twice with equal options
- **THEN** both runs produce equal captures

### Requirement: REQ-TKIT-08 Public addon conformance
The SDK testing entry SHALL expose verifyAddon({ manifest, fixtures, supportedApiVersions }) returning structured per-check results for manifest validity, supported versions, lazy loading, serialization, headless execution, valid presentation blocks, no direct terminal writes, errors, cancellation and declared views.

#### Scenario: Valid external consumer
- **WHEN** a disposable consumer imports only public exports and runs a valid fixture
- **THEN** checks pass without TTY or real credentials and JSON envelopes agree with logical results

#### Scenario: Invalid package
- **WHEN** the manifest is invalid or the API unsupported
- **THEN** the report retains the SDK validation code and no handler runs

#### Scenario: Misbehaving loader
- **WHEN** a fixture eagerly loads a view, fails cancellation or returns unserializable data
- **THEN** the corresponding check fails with a safe identifier and missing required evidence cannot pass

#### Scenario: Handler writes to the terminal
- **WHEN** a headless handler writes to `process.stdout` or calls `console.log` during a fixture
- **THEN** the no-direct-terminal-writes check fails with a safe identifier and the run does not abort

#### Scenario: Invalid blocks
- **WHEN** a handler returns a block outside the vocabulary
- **THEN** the valid-blocks check fails naming the first issue

### Requirement: REQ-TKIT-09 Published compatibility evidence
The conformance matrix SHALL pin concrete host, SDK and addon versions, exercise a previously published compatible addon on the current host and test the reverse pairing where declared supported.

#### Scenario: Published consumer
- **WHEN** a compatible previous addon is installed outside workspace links
- **THEN** the report identifies exact artifacts and execution results for both supported directions

#### Scenario: Missing artifact
- **WHEN** the registry is offline or a required release cannot be obtained
- **THEN** the matrix reports incomplete evidence and cannot substitute a workspace link or mark the pair passed

### Requirement: REQ-TKIT-10 Rendering helper
The testing entry SHALL expose a helper that renders blocks to plain text with the host's rules (theme, width, sanitization, no color), so a test can assert or snapshot human output without the engine.

#### Scenario: Snapshot of a result
- **WHEN** a test renders the blocks of a handler result at width 60
- **THEN** it receives the same text the host writes to stdout for that width without color

### Requirement: REQ-TKIT-11 Simulated processes
The options SHALL accept a process handler that receives each `process.spawn` call and returns a scripted process (bytes to emit on stdout and stderr, a function receiving stdin bytes, an exit) or a spawn failure. Without a handler, `process.spawn` SHALL resolve to `NOT_FOUND/EXECUTABLE_NOT_FOUND` and no real process SHALL start. Each spawn and kill SHALL be recorded in the captures.

#### Scenario: Scripted process
- **WHEN** the handler answers `spawn("devin", ["acp"])` with a process that echoes each stdin line on stdout
- **THEN** the addon reads its own line back, and the captures record the spawn with executable and arguments

#### Scenario: No handler
- **WHEN** a command calls `process.spawn` and no handler is set
- **THEN** it resolves to `Err` `NOT_FOUND/EXECUTABLE_NOT_FOUND` and no process starts

#### Scenario: Kill is recorded
- **WHEN** the addon kills a scripted process
- **THEN** the process's `exited` resolves with a signal and the captures record the kill
