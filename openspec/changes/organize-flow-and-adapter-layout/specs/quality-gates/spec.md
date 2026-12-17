# Spec Delta

## ADDED Requirements

### Requirement: REQ-GATE-17 Distinct flow and handler filenames
Flow sources, flow diagrams and handler files SHALL carry a descriptive name (`<name>.flow.ts`, `<name>.flow.mmd`, `<module>.handlers.ts`). The boundary check MUST fail on a generic name or on two flow files with the same name in one project.

#### Scenario: Generic name
- **WHEN** a project contains `flow.ts`, `flow.mmd`, `flows.ts` or `handlers.ts` under its packages
- **THEN** the check fails naming the file and the expected form

#### Scenario: Duplicate name
- **WHEN** two directories of one project each contain `update.flow.ts`
- **THEN** the check fails naming both paths

#### Scenario: Descriptive names
- **WHEN** every flow and handler file has a distinct descriptive name
- **THEN** the check reports nothing for the naming rule
