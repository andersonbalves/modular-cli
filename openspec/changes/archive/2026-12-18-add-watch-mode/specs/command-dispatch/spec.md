# Spec Delta

## ADDED Requirements

### Requirement: REQ-CMD-11 Watch flag position
The CLI SHALL treat `--watch` as a host flag only when it is the first argument. At any other position it SHALL be passed to the command like any other option, so an Addon may declare its own `--watch` option.

#### Scenario: Leading flag
- **WHEN** `modular-cli --watch skills list` runs with a development Addon directory set
- **THEN** the command runs under the supervisor

#### Scenario: Addon option
- **WHEN** an Addon declares a `--watch` option and `modular-cli tail logs --watch` runs
- **THEN** the option reaches the command and no supervisor starts
