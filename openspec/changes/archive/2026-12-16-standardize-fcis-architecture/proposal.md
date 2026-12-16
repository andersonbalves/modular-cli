# Proposal

## Why

The engine mixes read projections, prepared handles and write orchestration in admin-reads/list-addons.ts. Concrete factory selection in build-module-context.ts makes lazy composition hard to verify.

## What Changes

- Pilot install end to end, extract reads and writes, then group outbound adapters by capability.
- Move concrete factory selection to bootstrap behind lazy providers.
- Enforce the convention after migration and compare boot with the baseline.

Out of scope includes changing CLI semantics, moving every workspace at once or introducing a DI container.

## Capabilities

### New Capabilities



### Modified Capabilities

- `quality-gates` — Enforce composition and navigable flow boundaries.

## Impact

- Roadmap 3/6. Apply after `benchmark-and-compare-acceptance-runners`.
- Risk level — rules. Scope covers app/core engine, cli bootstrap, module callers and boundary fixtures.
- Existing addons require no migration. SDK exports remain stable. Preserve TUI components, manifest apiVersion 1 and JSON envelope v1.
- Use Host, Engine, Module and Addon as defined in GLOSSARY.md. Follow docs/adr/ 0002, 0007, 0009. Propose an ADR covering flow directories and lazy composition.
