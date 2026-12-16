# Proposal

## Why

The current warm-cache import test cannot explain startup latency or the cost of Cucumber setup. A fair comparison requires two independently runnable executors over the full suite.

## What Changes

- Measure startup before restructuring the engine.
- Instrument and optimize the TypeScript baseline, then implement Rust in release mode against the same PT-BR features.
- Retain both runners, publish reproducible paired results and defer any retirement decision to the maintainer.

Out of scope includes changing production boot, weakening REQ-CMD-10, selecting a winner or shipping Rust.

## Capabilities

### New Capabilities

- `performance-benchmarks` — Boot and end-to-end measurement protocol.
- `acceptance-runners` — Shared scenario semantics and dual execution.

### Modified Capabilities



## Impact

- Roadmap 2/6. Apply after `harden-runtime-and-test-infrastructure`.
- Risk level — rules. Scope covers app/core cli tests, acceptance, separate development-only Cargo project and task entry points.
- Existing addons require no migration. SDK exports remain stable. Preserve TUI components, manifest apiVersion 1 and JSON envelope v1.
- Use Host, Engine, Module and Addon as defined in GLOSSARY.md. Follow docs/adr/ 0002, 0007. Propose an ADR covering coexistence of acceptance runners.
