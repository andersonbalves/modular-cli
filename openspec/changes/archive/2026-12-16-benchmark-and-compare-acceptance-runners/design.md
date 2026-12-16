# Design

## Context

The module-load gate warms 20 addons. Cucumber loads steps/**/*.ts and publishes Verdaccio fixtures before scenarios. REQ-CMD-10 is unconditional while REQ-DISC-03/04 allow cache reconstruction.

## Goals / Non-Goals

Observe cold rebuilds separately and retain the existing warm gate. Report any conflict with the unconditional rule for separate review. No boot optimization or contract relaxation is implied.

## Decisions

In core test tooling, pair(CaseId[], CaseId[]) -> ParityDiff keys examples by relative URI and source locations. summarize(Sample[]) -> Report partitions cache and worker conditions. Use a monotonic clock and measure uninstrumented elapsed time separately from import and filesystem probes. Keep raw samples, record unsupported counters and avoid thresholds before variance is understood.

Use a standalone Cargo release binary with PT-BR Gherkin support and native steps. Delegating steps to Cucumber would confound runner costs. Share immutable fixtures, the built test entry and expected effects. Split TS steps by vocabulary, measure fixture publication once per run, and isolate homes, ports and trace IDs. Serialize global registry and stub resets in both runners. Keep the existing TS script independent and add opt-in tasks for Rust and parity.

### Planned pipeline

```mermaid
flowchart TD
  A["E: Read conditions of each run"] --> B{"D: Services up?"}
  B -->|yes| C["E: Run both orders in isolation"]
  B -->|no| F["F: Mark comparison invalid"]
  C --> N["P: Normalize case keys"]
  C -->|failure| F
  N --> M{"D: Matching inputs?"}
  M -->|yes| D["P: Compare case evidence"]
  M -->|no| F
```

### Failure mapping

| Condition | Code or surface | Exit | Human diagnostic |
| --- | --- | --- | --- |
| Missing service or worker crash | tooling | 1 | incomplete pair |
| Case mismatch or skipped step | tooling | 1 | case and step diff |

CLI failures use the v1 JSON error envelope with the same code and no raw cause. Tooling reports use their own process status outside CLI stdout.

### Boundaries and evidence

Unit-test pairing and quantiles, permute case order, inject bad steps and compare isolated homes. Replay all existing PT-BR @REQ-* scenarios including @REQ-CMD-09, @REQ-INST-12 and telemetry with the local services.

No public SDK changes. Preserve package boundaries and lazy boot. Development tooling stays outside shipped entry points. No FCIS exceptions.

## Risks / Trade-offs

Parallel startup can distort measurements → alternate order and report clean totals as well as phase timings.

## Migration Plan

Capture unchanged TS first, then optimized TS, Rust pilot and full matrix. Disable comparison tasks independently on regression. Retain both entry points.
