# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-GATE-13 Incremental test evidence
The inventory SHALL require a unit twin `<name>.test.ts(x)` beside every source file with behavior, accepting only justified exemptions. Enforcement SHALL begin only in reviewed scopes and apply to new behavior.

#### Scenario: New untested rule
- **WHEN** a new behavioral file in an enforced scope lacks a twin and an exemption
- **THEN** the check fails naming the missing twin

#### Scenario: Grouped suite is not a twin
- **WHEN** a file is exercised only by another file's test or by a typed suite such as `.int.test`
- **THEN** the file is reported as missing

#### Scenario: Existing exceptions
- **WHEN** a type-only barrel or a process entry point has a documented classification
- **THEN** the report shows the rationale without demanding a test

## ADDED Requirements

### Requirement: REQ-GATE-18 Test type in the filename
Test files SHALL declare their type by suffix: `.test` for the unit twin, `.int.test`, `.pbt.test`, `.contract.test` or `.gate.test` otherwise. The check MUST fail when a name or its content contradicts this.

#### Scenario: Retired suffix
- **WHEN** a file ends in `.integration.test.ts`, `.registry.test.ts` or `.spec.test.ts`
- **THEN** the check fails naming the accepted suffixes

#### Scenario: Plain test without a source
- **WHEN** a `.test` file under `packages/` has no source file of the same name beside it
- **THEN** the check fails asking for a type suffix or a rename

#### Scenario: Property outside a property file
- **WHEN** a test file anywhere in the project without the `.pbt.test` suffix loads `fast-check` or `@fast-check/*`, statically, by re-export or dynamically
- **THEN** the check fails naming the file
