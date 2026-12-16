# Spec Delta

## ADDED Requirements

### Requirement: REQ-GATE-10 Core test type coverage
Core typechecking SHALL cover package and nested module tests, TSX, helpers and acceptance steps in pre-commit and manual checks. Production builds MUST exclude test sources.

#### Scenario: Type error outside src
- **WHEN** a test fixture introduces a type error under package test or acceptance steps
- **THEN** both checks fail with file and location even when no production file imports it

#### Scenario: Clean distribution
- **WHEN** the corrected fixtures pass and the production build runs
- **THEN** test helpers and step definitions are absent from the shipped artifact
