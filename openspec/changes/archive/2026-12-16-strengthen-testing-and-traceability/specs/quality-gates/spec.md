# Spec Delta

## ADDED Requirements

### Requirement: REQ-GATE-13 Incremental test evidence
The inventory SHALL classify behavioral files, grouped coverage and justified exceptions per project. Enforcement SHALL begin only in reviewed scopes and apply to new behavior.

#### Scenario: New untested rule
- **WHEN** a new behavioral file in an enforced scope lacks a twin or reviewed mapping
- **THEN** the check fails naming the missing evidence

#### Scenario: Existing exceptions
- **WHEN** a type-only barrel or grouped integration test has a documented classification
- **THEN** the report shows the rationale and verifies referenced paths without demanding a duplicate test

### Requirement: REQ-GATE-14 Requirement traceability
The report SHALL link active requirement IDs with tests, feature tags and flow tables, distinguish missing evidence from missing E2E tags and flag duplicates, orphan references and broken links.

#### Scenario: Grouped IDs
- **WHEN** a suite mentions REQ-DISC-03/04/05 and an archive repeats those requirements
- **THEN** each active ID receives its own evidence and archived duplicates are ignored

#### Scenario: Adoption
- **WHEN** a fixture includes an unknown tag, duplicate definition or stale link
- **THEN** the report locates each finding and only reviewed blocking rules fail on new regressions

### Requirement: REQ-GATE-15 Reproducible properties and models
Invariant failures SHALL expose a replayable seed, shrink path and minimized counterexample. The prepared-operation model SHALL compare actual outcomes and resource ownership after each generated action.

#### Scenario: Ownership fault
- **WHEN** a generated sequence crosses owners, repeats finalization or injects a setup failure
- **THEN** replay reproduces any mismatch in lock ownership, staging, committed state or handle validity

### Requirement: REQ-GATE-16 Mutation pilot
The domain mutation pilot SHALL report killed, surviving, uncovered and timed-out mutations, elapsed cost and reproducible scope separately from coverage.

#### Scenario: Survivor review
- **WHEN** a controlled rule mutation survives
- **THEN** the report identifies the rule and evidence gap without imposing a repository-wide threshold

#### Scenario: Tool failure
- **WHEN** the mutation process crashes
- **THEN** the run is marked incomplete with a failing tool status and no passing score
