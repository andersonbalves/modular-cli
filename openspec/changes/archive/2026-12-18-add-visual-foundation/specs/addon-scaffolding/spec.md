# Spec Delta

## ADDED Requirements

### Requirement: REQ-SCAF-04 Generated code follows the visual identity
The generated headless command SHALL return presentation blocks and report work through `ui`, SHALL include a conformance test, and the generated lint configuration SHALL forbid `console` and direct `process.stdout` use in headless code.

#### Scenario: Generated handler uses blocks
- **WHEN** the generated headless handler is inspected
- **THEN** it returns blocks and never writes to the terminal directly

#### Scenario: Generated conformance passes
- **WHEN** a project is generated and its tests run
- **THEN** the conformance test passes without edits

#### Scenario: Direct write is linted
- **WHEN** a headless source file calls `console.log`
- **THEN** the generated lint script fails
