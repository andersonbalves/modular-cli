# flow-replay Specification

## Purpose

Enables deterministic comparison of synthetic addon installation decisions and requested effects.

## Requirements

### Requirement: REQ-REPLAY-01 Synthetic installation replay
Replay SHALL accept only versioned synthetic installation fixtures with allowlisted inputs, port responses, clock and IDs. It MUST compare decisions, requested effects in order and final result entirely in memory.

#### Scenario: Repeatability
- **WHEN** the same success or consent-refusal fixture runs twice
- **THEN** both runs produce identical observations without network, npm, OS locks or CLI home writes

#### Scenario: Drift
- **WHEN** an expected port interaction changes, is missing or remains unused
- **THEN** the replay fails at the first differing position and reports a sanitized field path

### Requirement: REQ-REPLAY-02 Input containment
Replay SHALL reject unknown versions, extra fields, credentials and incomplete fixtures before invoking the flow. It MUST never substitute a live adapter.

#### Scenario: Sensitive input
- **WHEN** a fixture contains a raw environment, token or unsupported version
- **THEN** validation fails without echoing the value or executing effects
