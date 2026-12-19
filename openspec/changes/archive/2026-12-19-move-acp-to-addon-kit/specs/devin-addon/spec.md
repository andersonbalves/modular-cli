## MODIFIED Requirements

### Requirement: REQ-DEVIN-01 Manifest
The addon SHALL have id and command prefix `devin`, depend only on `@modular-cli/sdk`, `@modular-cli/tui-components`, `@modular-cli/acp-kit` and their peers, declare `permissions: { spawn: ["devin"] }` and no other permission, and pass `verifyAddon`.

#### Scenario: Conformance
- **WHEN** `verifyAddon` runs on the manifest with its fixtures
- **THEN** every check passes

#### Scenario: Permissions
- **WHEN** the manifest is inspected
- **THEN** it declares `spawn: ["devin"]` only
