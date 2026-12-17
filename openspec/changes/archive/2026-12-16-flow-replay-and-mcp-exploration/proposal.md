# Proposal

## Why

A synthetic installation trace can make decision drift reproducible. A separate MCP experiment can test whether catalog metadata is sufficient to expose safe queries.

## What Changes

- Replay one installation flow with synthetic inputs and in-memory ports.
- Prototype explicitly selected read-only tools over the host catalog from change 05, preserving authorization and consent.

Out of scope includes production recording, public MCP distribution, arbitrary command execution or write tools.

## Capabilities

### New Capabilities

- `flow-replay` — Deterministic synthetic replay.
- `mcp-command-exposure` — Opt-in read-only MCP prototype.

### Modified Capabilities



## Impact

- Roadmap 6/6. Apply after `addon-conformance-and-diagnostics`.
- Risk level — critical. Scope covers app/core engine test support, isolated development tools and catalog integration.
- Existing addons require no migration. SDK exports remain stable. Preserve TUI components, manifest apiVersion 1 and JSON envelope v1.
- Use Host, Engine, Module and Addon as defined in GLOSSARY.md. Follow docs/adr/ 0001, 0005, 0009. Propose an ADR covering synthetic replay boundaries and opt-in MCP exposure.
