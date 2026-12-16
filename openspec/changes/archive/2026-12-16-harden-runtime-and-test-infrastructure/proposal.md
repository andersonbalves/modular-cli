# Proposal

## Why

A prepared addon operation can lose its cleanup path before commit starts. A child exiting before a stderr marker can hide the failure until timeout, and the core typecheck misses package tests and acceptance steps.

## What Changes

- Keep cleanup available for install and update through ownership transfer.
- Settle marker waits and reap all scenario children before deleting homes.
- Check tests and steps in manual and hook runs while keeping production builds clean.

Out of scope includes changing journal recovery, retry policy or the module API signatures.

## Capabilities

### New Capabilities



### Modified Capabilities

- `module-contract` — Prepared handle failure and concurrency guarantees.
- `development-workflow` — Scenario process lifetime.
- `quality-gates` — Core typecheck coverage.

## Impact

- Roadmap 1/6. First change of this cycle.
- Risk level — critical. Scope covers app/core engine, cli tests, acceptance and gates.
- Existing addons require no migration. SDK exports remain stable. Preserve TUI components, manifest apiVersion 1 and JSON envelope v1.
- Use Host, Engine, Module and Addon as defined in GLOSSARY.md. Follow docs/adr/ 0001, 0004, 0007. Propose an ADR covering resource ownership across prepare and commit.
