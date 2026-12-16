# Design

## Context

The three projects already have coverage and boundary gates. Grouped IDs appear in flow READMEs and the module-load gate covers a requirement outside Gherkin.

## Goals / Non-Goals

Distinguish coverage by behavior from filename conventions and measure mutation cost only in a bounded pilot.

## Decisions

Use project-local tooling for classify(FileFacts) -> Twin | Grouped | Exempt | Missing. Recognize behavior in barrels, allow documented type-only, fixture and generated exceptions, and validate grouped links. A repository report reads active spec headings, feature tags, suite titles and flow tables, expands grouped IDs and matches canonical paths. Avoid counting archives and example snippets. Version the reviewed baseline and fail only new violations in enabled scopes.

Use fast-check commands over an independent model of owner, handle state, generation and lock. Include refusal, concurrent commit barriers and loader faults. Record runner version, seed and shrink path. Mutate a small consent or version-selection domain target in an isolated copy. Keep survivors reviewable before choosing budgets.

### Planned pipeline

```mermaid
flowchart TD
  A["P: Classify evidence"] --> B{"D: Reviewed scope"}
  B -->|accepted| C["E: Run model and mutation pilot"]
  C --> D["P: Compare baseline"]
  B -->|rejected| F["F: Report located regression"]
  C -->|failure| F
```

### Failure mapping

| Condition | Code or surface | Exit | Human diagnostic |
| --- | --- | --- | --- |
| Missing or orphan evidence | tooling | 1 in enforced scope | ID and path |
| Counterexample or crashed pilot | tooling | 1 | replay details or incomplete report |

CLI failures use the v1 JSON error envelope with the same code and no raw cause. Tooling reports use their own process status outside CLI stdout.

### Boundaries and evidence

Use parser golden fixtures, generated ID groups, model traces against real temp homes and a known mutant. Map @REQ-INST-07 and @REQ-INST-12 to existing PT-BR features. Keep tool self-tests outside product E2E.

No public SDK changes. Preserve package boundaries and lazy boot. Development tooling stays outside shipped entry points. No FCIS exceptions.

## Risks / Trade-offs

Text matching can overstate coverage → include negative fixtures and manual evidence review before enforcement.

## Migration Plan

Start report-only across projects. Enable incremental checks in the reviewed installation pilot, then expand by explicit review. Roll back enforcement by restoring report mode.
