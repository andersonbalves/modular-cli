# Proposal

## Why

Coverage percentages alone cannot show which invariant protects a requirement. Grouped tests and non-Gherkin evidence need explicit attribution before checks can block regressions.

## What Changes

- Classify twins and exceptions across three projects and pilot incremental enforcement.
- Publish traceability, reproducible properties, a prepared-operation model and a bounded mutation experiment.
- Review the pilot before expanding mandatory rules.

Out of scope includes retroactive mass file splits, mandatory E2E for every ID or a global mutation threshold.

## Capabilities

### New Capabilities



### Modified Capabilities

- `quality-gates` — Incremental evidence checks, invariant testing and mutation reports.

## Impact

- Roadmap 4/6. Apply after `standardize-fcis-architecture`.
- Risk level — rules. Scope covers app/api, app/core and app/addons-examples test tooling, OpenSpec evidence and hook configuration.
- Existing addons require no migration. SDK exports remain stable. Preserve TUI components, manifest apiVersion 1 and JSON envelope v1.
- Use Host, Engine, Module and Addon as defined in GLOSSARY.md. Follow docs/adr/ 0007. Propose an ADR covering evidence policy and incremental adoption.
