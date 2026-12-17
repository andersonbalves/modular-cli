# Design

## Context

SDK testing.ts exposes deterministic fakes and runCommand. scripts/contract-smoke.ts already installs packages in a disposable consumer. Boot refresh-manifest-cache can import and persist entries, which is unsafe during diagnosis.

## Goals / Non-Goals

Keep conformance developer-only and separate execution of provided fixtures from read-only host metadata inspection. Preserve existing addon command ownership.

## Decisions

In api/sdk/testing, checkManifest(input) -> Check[] precedes any fixture execution. Reuse runCommand with controlled ports and capture tables. Check lazy loading with instrumented loaders, serialize logical outcomes through the public envelope and exercise declared views in a disposable renderer. Keep package installation and compatibility pairing in external smoke tooling. Pin host, addon and SDK versions by immutable artifact identity.

In core engine/domain projectHealth(Snapshot) -> Finding[] and catalog(VisibleDescriptors) -> CatalogV1 use allowlisted metadata. Wire early host query routing in cli/bootstrap before normal home initialization, recovery and manifest refresh. Read bounded snapshots of runtime, registry configuration, current pointer, cache and journal. No network probes or code imports. Treat changing snapshots as indeterminate. Prefer this path over ordinary discovery because it cannot repair a corrupt home.

Use self doctor, self commands and self describe <path...> under the already reserved self root. Register the routes with the existing self module metadata and route reads through a narrow host query capability. New top-level roots would break valid addon prefixes. Completed checks return findings even for degraded health. Emit catalogVersion 1 within envelope data and represent unknown effects explicitly.

### Planned pipeline

```mermaid
flowchart TD
  A["P: Decode public metadata"] --> B{"D: Validate and authorize"}
  B -->|accepted| C["E: Read snapshots or run isolated fixtures"]
  C --> D["P: Render structured report"]
  B -->|rejected| F["F: Return safe diagnostic"]
  C -->|failure| F
```

### Failure mapping

| Condition | Code or surface | Exit | Human diagnostic |
| --- | --- | --- | --- |
| Invalid manifest | VALIDATION/INVALID_MANIFEST | 2 in CLI contexts | Manifesto inválido |
| Unknown path | NOT_FOUND/COMMAND_NOT_FOUND | 4 | Comando não encontrado |
| Unreadable snapshot | INTERNAL/UNEXPECTED_FAILURE | 1 | Falha no diagnóstico |

CLI failures use the v1 JSON error envelope with the same code and no raw cause. Tooling reports use their own process status outside CLI stdout.

### Boundaries and evidence

Generate descriptor orders and secret canaries, test invalid fixtures, pack an external consumer in Verdaccio and run PT-BR @REQ-DIAG-01 and @REQ-DIAG-02 with both runners.

Only the testing entry gains an SDK export. Preserve package boundaries and lazy boot. Development tooling stays outside shipped entry points. No FCIS exceptions.

## Risks / Trade-offs

Metadata can be incomplete → expose unknown fields and diagnostics instead of importing handlers.

## Migration Plan

Ship the additive testing export first, sync published dev consumers, then add host routing and test examples. Roll back routing independently and retain published exports.
