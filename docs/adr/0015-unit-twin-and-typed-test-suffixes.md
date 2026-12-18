# 0015. One unit twin per behavioral file and typed test suffixes

- Status: accepted
- Date: 2026-12-17
- Supersedes: the evidence classification of [0012](0012-test-evidence-and-incremental-enforcement.md)

## Context

ADR 0012 accepted a "grouped" mapping as evidence: a file was covered if a listed suite imported it. The tree therefore does not show what protects each file, and unit, integration and property tests share the `.test` suffix.

## Decision

- **Every source file with behavior under `packages/*/src` has a unit twin** `<name>.test.ts(x)` beside it. Classification is twin, exempt or missing. Only barrels, declaration-only files (by analysis) and entry points or fixtures with a written reason are exempt; "covered elsewhere" is not a reason.
- **A unit twin exercises the file's own exports** with its collaborators replaced at ports. For I/O adapters this means fakes or mocks; real file system or registry assertions live in `.int.test` suites.
- **The test type is in the filename**: `.test` (unit twin), `.int.test`, `.pbt.test`, `.contract.test`, `.gate.test`. `.integration.test`, `.registry.test` and `.spec.test` are not used. Among test files, only `.pbt.test` ones load `fast-check` or `@fast-check/*` (helpers and generators they share may import it too); the naming rule covers every directory of a project. `.flow.test` and `.state.test` are ordinary twins of `*.flow.ts` and `*.state.ts`.
- **Debt is carried by `baseline`**, so a scope can be enforced for new behavior before all of its twins exist.

Traceability, incremental enforcement, replay and mutation stay as ADR 0012 decided.

## Consequences

- More test files, more run time, and adapter twins with fakes that may need changes on refactors. Assertions target port calls and results, not internals.
- A twin proves that a file is exercised, not that the test is good; review and the mutation pilot cover that gap.

## Alternatives considered

- **Keep grouped mappings.** Rejected: the mapping has to be read in a config to know what protects a file.
- **Rewrite ADR 0012 in place.** Rejected: loses the record of why grouping was chosen.
