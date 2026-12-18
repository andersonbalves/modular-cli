# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-DEV-03 Package naming
Every package SHALL be published under the `@modular-cli` scope with the names defined by the package boundary ADRs: `sdk`, `ui-core` and `tui-components` in the api project; `cli`, `engine`, `module-api` and one package per module in the core project.

#### Scenario: Package names match the boundaries
- **WHEN** the package manifests of the api and core projects are listed
- **THEN** their names are exactly `@modular-cli/sdk`, `@modular-cli/ui-core`, `@modular-cli/tui-components`, `@modular-cli/cli`, `@modular-cli/engine`, `@modular-cli/module-api`, `@modular-cli/addon-manager` and `@modular-cli/config-manager`

#### Scenario: Dependency order in development publishing
- **WHEN** the api project is published for development
- **THEN** `ui-core` is published before the packages that depend on it, and consumers resolve every package to the version just published
