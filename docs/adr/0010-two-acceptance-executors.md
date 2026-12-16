# ADR 0010 — Two acceptance executors over one Gherkin corpus

- **Status** — accepted
- **Date** — 2026-12-16

## Context

A warm-cache import gate cannot explain startup latency or what Cucumber setup costs. Comparing test runtimes fairly needs two executors that run the whole suite independently and can be checked against each other.

## Decision

The PT-BR features in `app/core/acceptance/features` have two executors:

- **Cucumber** with TypeScript steps, the default. It does not require Cargo.
- A **Rust** binary in `app/core/acceptance-rs` with native steps over the built CLI. It is development-only, opt-in and never shipped.

Both use the same fixtures, the same test entry, the same tag expressions and the same rule that serializes scenarios that reset shared service state.

`app/core/bench` judges parity (case identities, step outcomes and process exits) and publishes paired measurements. It names no winner: retiring an executor is a separate decision of the maintainer.

## Consequences

- Every new or changed step is written twice; the parity command fails on a step missing in either side.
- Contributors who never run the Rust executor need no Rust toolchain, so it can fall behind until someone runs parity.

## Alternatives considered

- **Rust delegating steps to Cucumber** — it would confound the runner costs being measured.
- **The `cucumber` crate** — the executor uses the `gherkin` parser and its own small engine instead, so that case identities, statuses and reports follow Cucumber exactly.
