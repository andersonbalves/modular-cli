# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-PORT-01 Addon context
The SDK SHALL define `AddonContext` with `addonId`, the computed `trustTier` (`builtin`, `official` or `community`), `permissions` (granted, not declared), and the ports `config`, `logger`, `telemetry` and `auth`, and `HeadlessContext` as `AddonContext` plus the `ui` port. It SHALL NOT expose the installed-addon list, trust policy, install policy, file system or process access.

#### Scenario: Public surface excludes privileged data
- **WHEN** the export surface of the SDK is inspected
- **THEN** it contains no installed-addon list, trusted-registry list or install-policy type

#### Scenario: Headless context extends the addon context
- **WHEN** the types of `AddonContext` and `HeadlessContext` are compared
- **THEN** `HeadlessContext` has every member of `AddonContext` plus `ui`

## ADDED Requirements

### Requirement: REQ-PORT-10 UI port
`UiPort` SHALL offer `spinner(label)` returning a handle with `update(label)`, `succeed(text?)`, `fail(text?)` and `stop()`, and `progress({ total, label? })` returning a handle with `advance(n?)`, `set(value, label?)`, `done()` and `fail()`. Every method SHALL return synchronously, SHALL NOT throw and SHALL return no `Result`.

#### Scenario: Synchronous and infallible
- **WHEN** an addon calls any `ui` method with valid or invalid arguments
- **THEN** the call returns without throwing and without a failure value
