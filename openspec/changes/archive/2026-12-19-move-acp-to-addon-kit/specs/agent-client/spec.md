## ADDED Requirements

### Requirement: REQ-AGENT-15 Distribution outside the public API
The ACP client and its chat view SHALL ship as the example library `@modular-cli/acp-kit`, published with the example addons, and SHALL NOT be part of the public API. No package of the public API (`sdk`, `tui-components`, `ui-core`) SHALL depend on the ACP SDK or contain ACP protocol code. An addon that uses the kit SHALL declare it as an ordinary dependency, installed with the addon; the Host SHALL NOT provide or share it.

#### Scenario: Public API without ACP
- **WHEN** the dependencies and sources of the public API packages are inspected
- **THEN** none depends on `@agentclientprotocol/sdk` and no `@modular-cli/agent-client` package exists

#### Scenario: Addon installs the kit
- **WHEN** an addon that depends on `@modular-cli/acp-kit` is installed from the registry
- **THEN** the kit is installed in the addon's own dependencies and its view still uses the Host's single `react`, `ink`, `sdk` and `tui-components`

#### Scenario: Behavior unchanged
- **WHEN** the Devin addon chats with the scripted agent after the move
- **THEN** the session, transcript, permissions, mentions and full-screen layout behave as REQ-AGENT-01..14 describe
