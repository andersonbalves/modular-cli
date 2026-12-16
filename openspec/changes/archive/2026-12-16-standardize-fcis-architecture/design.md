# Design

## Context

list-addons.ts owns both projection and mutation. build-module-context.ts chooses npm, inspector, session, installation and scaffold factories despite the composition role of cli/bootstrap/wire.ts.

## Goals / Non-Goals

Keep the engine private and preserve the behavior fixed in change 01. Limit the first layout check to the installation slice.

## Decisions

Keep listAddons(CommandSource[]) -> Result<InstalledAddonView[]> pure. Extract handle ownership under application/addons and group orchestration under application/addons/flows/install with flow.ts, flow.mmd and README. Reuse existing prepare, update and journal steps without duplicating decisions. Group outbound filesystem, registry and inspection adapters by capability. Keep module-api types independent.

Engine bootstrap exports deferred provider construction to cli/bootstrap/wire.ts. Pass concrete capabilities by injection, avoiding eager barrel exports and generic service locators. Memoize per invocation where safe. Extend scripts/boundaries.ts using import edges and re-export resolution with cycle protection. Permit type-only edges and direct calls on provided ports.

### Planned pipeline

```mermaid
flowchart TD
  A["P: Project installed sources"] --> B{"D: Read or write"}
  B -->|accepted| C["E: Resolve selected providers"]
  C --> D["P: Run existing install flow"]
  B -->|rejected| F["F: Propagate existing error"]
  C -->|failure| F
```

### Failure mapping

| Condition | Code or surface | Exit | Human diagnostic |
| --- | --- | --- | --- |
| Boundary or broken link | tooling | 1 | importing path and rule |
| Busy writer | CONFLICT/OPERATION_IN_PROGRESS | 5 | Operação em andamento |
| Missing consent | AUTH/CONSENT_REQUIRED | 3 | Consentimento necessário |

CLI failures use the v1 JSON error envelope with the same code and no raw cause. Tooling reports use their own process status outside CLI stdout.

### Boundaries and evidence

Test equivalent projections and order, generated handle sequences, valid and invalid import fixtures and module-load.gate.test.ts. Compare both runners on @REQ-INST-07 and @REQ-INST-12 with the same isolated registry.

No public SDK changes. Preserve package boundaries and lazy boot. Development tooling stays outside shipped entry points. No FCIS exceptions.

## Risks / Trade-offs

Mechanical moves obscure semantic changes → separate extraction, moves and enforcement into reviewable commits.

## Migration Plan

Characterize first, migrate the pilot and its callers, enable gates last. Revert gates before reversing moves. Keep user files unchanged.
