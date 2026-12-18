# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-TKIT-02 Test context with defaults
`createTestContext(options?)` SHALL return a headless context (`AddonContext` plus `ui`) with every port faked and documented defaults: addon id `test-addon`, trust tier `official`, an authenticated session, cwd `/workspace`, and only the env variables passed in options, all granted. The fake `ui` SHALL record every spinner and progress event in call order and write nothing.

#### Scenario: Defaults
- **WHEN** a test calls `createTestContext()` without options
- **THEN** `addonId` is `test-addon` and `auth.getSession()` resolves to a session

#### Scenario: ui recorded
- **WHEN** a handler advances a progress of total 4 twice and calls `done`
- **THEN** the captures list the start, two advances and the end with their values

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

## ADDED Requirements

### Requirement: REQ-TKIT-10 Rendering helper
The testing entry SHALL expose a helper that renders blocks to plain text with the host's rules (theme, width, sanitization, no color), so a test can assert or snapshot human output without the engine.

#### Scenario: Snapshot of a result
- **WHEN** a test renders the blocks of a handler result at width 60
- **THEN** it receives the same text the host writes to stdout for that width without color
