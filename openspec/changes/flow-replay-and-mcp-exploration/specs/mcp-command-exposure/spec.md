# Spec Delta

## Purpose

Evaluates controlled access to explicitly selected host queries through a local MCP tool surface.

## ADDED Requirements

### Requirement: REQ-MCP-01 Explicit tool selection
The development MCP prototype SHALL be opt-in and expose only allowlisted read-only host queries with explicit input and output schemas. Unknown effects, arbitrary argument forwarding and addon execution MUST be excluded.

#### Scenario: Disabled prototype
- **WHEN** the ordinary CLI starts
- **THEN** no MCP listener starts and no prototype modules are loaded

#### Scenario: Catalog selection
- **WHEN** the catalog includes a write, an addon command or an entry with incomplete metadata
- **THEN** none is listed or invocable even by direct name

### Requirement: REQ-MCP-02 Host authorization on every call
The prototype SHALL validate input, delegate authorization and consent to the host on each invocation and validate output before returning sanitized structured results.

#### Scenario: Allowed call
- **WHEN** an authorized client submits valid arguments for a selected query
- **THEN** the response agrees with the host query and has no extra fields

#### Scenario: Revoked permission
- **WHEN** a grant is revoked after listing or consent cannot be obtained
- **THEN** the host denies execution without prompting, disclosing secrets or returning cached results

#### Scenario: Invalid contract
- **WHEN** input is malformed, output violates its schema or the host fails
- **THEN** a sanitized tool error is returned without raw process output and invalid input never reaches dispatch
