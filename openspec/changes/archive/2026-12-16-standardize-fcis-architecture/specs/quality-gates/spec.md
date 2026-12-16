# Spec Delta

## ADDED Requirements

### Requirement: REQ-GATE-11 Lazy adapter composition
The engine boundary check SHALL restrict concrete outbound factory selection to composition roots and report the offending import chain. Type-only references and injected capabilities remain valid.

#### Scenario: Indirect factory selection
- **WHEN** application selects a concrete adapter by static import, dynamic import or re-export
- **THEN** the check fails with source, destination and rule

#### Scenario: Lazy provider
- **WHEN** bootstrap supplies a deferred adapter to an application flow
- **THEN** the boundary check passes and warm help and version never instantiate the provider

### Requirement: REQ-GATE-12 Installation flow navigation
The migrated installation pilot SHALL provide a discoverable entry, diagram, traceability table and linked tests under the existing layer boundaries. Checks SHALL restrict this layout rule to migrated flows.

#### Scenario: Missing evidence
- **WHEN** a pilot link points at a moved test or missing flow diagram
- **THEN** validation identifies the stale path and flow

#### Scenario: Unmigrated area
- **WHEN** a legacy flow outside the pilot retains its current structure
- **THEN** the pilot layout check leaves it untouched
