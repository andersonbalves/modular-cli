# cli-diagnostics Specification

## Purpose

Lets users inspect CLI health and discover available commands without executing installed addons.

## Requirements

### Requirement: REQ-DIAG-01 Read-only health report
`self doctor` SHALL report runtime, CLI home, registry configuration, cache and pending recovery without network, imports of installed code, repair or home writes. A completed report exits 0 with per-check status, PT-BR text or one v1 success envelope under `--json`.

#### Scenario: Damaged home
- **WHEN** cache is corrupt and a pending journal exists
- **THEN** the report flags both with safe next steps, leaving every file unchanged

#### Scenario: Missing or offline home
- **WHEN** no local cache exists and registry access is unavailable
- **THEN** the report distinguishes unavailable evidence from healthy checks without creating files or printing credentials

#### Scenario: Fatal read error
- **WHEN** an unexpected I/O failure prevents inspection
- **THEN** the command exits 1 with INTERNAL/UNEXPECTED_FAILURE in human or JSON form

### Requirement: REQ-DIAG-02 Versioned command metadata
`self commands` and `self describe <path...>` SHALL expose visible host and cached addon commands in stable path order as PT-BR text or one v1 JSON envelope with catalogVersion 1. Include origin, arguments, options, outputs, requirements and effects where known. Queries MUST preserve addon namespaces.

#### Scenario: Valid commands
- **WHEN** an installed addon owns doctor and the user requests self commands --json
- **THEN** the addon path remains valid and the host queries appear under self with unknown metadata explicitly marked

#### Scenario: Unavailable metadata
- **WHEN** an entry is stale, disabled or invalid
- **THEN** the catalog omits unavailable commands, marks partial results and never loads or repairs them

#### Scenario: Unknown command
- **WHEN** self describe names an absent or inaccessible path
- **THEN** the CLI exits 4 with NOT_FOUND/COMMAND_NOT_FOUND and reveals no hidden metadata

#### Scenario: Safe details
- **WHEN** a visible command declares sensitive options
- **THEN** the description omits secret defaults and values and never invokes the handler
