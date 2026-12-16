# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-INST-13 npm configuration and failures
npm SHALL be the npm of the active bundled runtime (the system npm only when the CLI runs from a development entry), SHALL run with the user's own configuration, overridable per operation by `--registry <url>`, and without installing peer dependencies. An npm failure SHALL fail with `NETWORK/REGISTRY_UNAVAILABLE` when the registry cannot be reached and `INTERNAL/NPM_FAILED` otherwise, including the last lines of npm output in the hint.

#### Scenario: Registry offline
- **WHEN** the registry is unreachable during install
- **THEN** the command fails with `NETWORK/REGISTRY_UNAVAILABLE`, exit 6, and nothing is committed

#### Scenario: Trust from resolved host
- **WHEN** a catalog package is installed with `--registry` pointing to a host not in the trusted registries
- **THEN** it is installed as `community` and requires consent

#### Scenario: Bundled npm used
- **WHEN** an addon is installed from a CLI installed in the CLI home and the system `PATH` has a different npm
- **THEN** the npm version recorded in the operation's diagnostics is the bundled runtime's npm
