# Proposal

## Why

Addon authors need a repeatable compatibility check outside the monorepo. Operators need to inspect runtime health and command availability without loading arbitrary addon code.

## What Changes

- Expose verifyAddon through @modular-cli/sdk/testing and test real published consumers.
- Add read-only `self doctor`, `self commands` and `self describe <path...>` in human and JSON modes under the reserved self root.

Out of scope includes automatic repair, publishing addons, shell completion or dry-run installation.

## Capabilities

### New Capabilities

- `cli-diagnostics` — Safe health checks and command metadata.

### Modified Capabilities

- `addon-testing-kit` — Public addon conformance suite.

## Impact

- Roadmap 5/6. Apply after `strengthen-testing-and-traceability`.
- Risk level — critical. Scope covers app/api SDK testing export, app/core CLI and engine, app/addons-examples and external contract smoke tests.
- Additive SDK testing export and CLI queries. Existing consumers retain their contracts. Preserve TUI components, manifest apiVersion 1 and JSON envelope v1.
- Use Host, Engine, Module and Addon as defined in GLOSSARY.md. Follow docs/adr/ 0001, 0002, 0009. Propose an ADR covering read-only diagnostics and conformance versioning.
