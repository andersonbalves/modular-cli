# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
