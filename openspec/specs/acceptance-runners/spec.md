# acceptance-runners Specification

## Purpose

Keeps two black-box acceptance executors comparable on a single Gherkin corpus.

## Requirements

### Requirement: REQ-RUN-01 Independently runnable executors
TypeScript and Rust SHALL remain independently runnable against the same complete PT-BR feature tree, tag filters, fixture policy and built CLI. The existing TypeScript command MUST work without Rust.

#### Scenario: Full suite
- **WHEN** either executor runs without filters
- **THEN** it expands the same outlines, examples, backgrounds and tags and runs every selected scenario with isolated state

#### Scenario: Selection
- **WHEN** the same tag expression is supplied to each executor
- **THEN** both report identical selected case IDs by feature path, scenario and example location

#### Scenario: Isolation
- **WHEN** parallel cases share registry or collector services
- **THEN** case-specific homes and correlations prevent interference and global mutations are serialized identically

### Requirement: REQ-RUN-02 Parity verdict
Parity SHALL require matching case identities, outcomes and assertions over stdout, stderr, exit, signal and observable effects. Neither runner may silently ignore undefined, skipped, duplicate or ambiguous cases.

#### Scenario: Missing case
- **WHEN** one runner omits or duplicates an example or lacks a step
- **THEN** comparison exits nonzero naming the case and reason

#### Scenario: Induced failure
- **WHEN** a child exits early or a step assertion fails
- **THEN** both identify the step and sanitized cause, clean up children and fail without waiting for the suite timeout
