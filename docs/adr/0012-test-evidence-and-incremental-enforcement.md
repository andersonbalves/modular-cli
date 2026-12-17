# 0012. Test evidence and incremental enforcement

- Status: accepted, partially superseded by [0015](0015-unit-twin-and-typed-test-suffixes.md) (evidence classification)
- Date: 2026-12-16

## Context

Line coverage does not show which test protects which requirement or invariant. Evidence already takes several forms (twin tests, grouped integration suites, a module-load gate outside Gherkin, grouped requirement IDs), so a filename rule alone would either demand duplicate tests or accept anything. Turning every rule on at once would block unrelated work on legacy findings.

## Decision

- **Evidence is classified per source file**: twin, grouped, exempt or missing. Barrels and declaration-only files are exempt by analysis; every other exception carries a written reason. A grouped mapping is accepted only if the test imports the file; reviewing that it exercises it remains a human check.
- **Traceability reads only declared sources**: active spec headings, suite and test titles, Gherkin tags and flow table rows, parsed rather than text-matched. Archived changes, comments, quoted snippets and fixtures never count. A missing Gherkin tag is not missing evidence.
- **Enforcement is incremental**: a check starts in report mode and blocks only in scopes and rules reviewed and listed in a versioned config, and only for findings outside its baseline. The first scope is the installation pilot. Expanding it is its own reviewed change; rolling back is emptying the list.
- **Invariants use models and replay**: fast-check properties and command models record seed, shrink path, replay path and fast-check version.
- **Mutation is measured, not gated**: a bounded pilot reports killed, surviving, uncovered and timed-out mutants and their cost. A crashed run is incomplete and fails. There is no score threshold.

## Consequences

- `evidence.ts` is copied into each project, like `boundaries.ts`, so a project still works in its own repository. The traceability report is repository-level because `openspec/` is, and it parses with the `oxc-parser` of `app/core`.
- Coverage thresholds are unchanged.
- Enforcement says a mapping exists and resolves, not that the test is good. Mutation and review cover that gap where it matters.

## Alternatives considered

- **Mandatory twin test per file.** Rejected: forces splitting integration suites that already prove the behaviour.
- **Infer grouped coverage from imports or coverage data.** Rejected: a barrel reaches everything, so nothing would ever be missing.
- **StrykerJS with a global threshold.** Deferred: the pilot needs a small, inspectable scope first, and a threshold without a measured baseline would be arbitrary.
