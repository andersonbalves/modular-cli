# Spec Delta

## MODIFIED Requirements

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
