# Design

## Context

The installation application uses real generations, npm and locks. The catalog from change 05 provides stable query metadata but cannot by itself establish permission.

## Goals / Non-Goals

Keep replay and MCP independently opt-in. The prototype can consume only reviewed host queries and cannot expose replay or use production credentials.

## Decisions

Build a test-only shell around the same engine installation decisions with injected memory adapters for home, lock, registry, inspector, clock and IDs. Use a strict versioned fixture decoder and a finite response queue. compare(expected, observed) -> Match | Divergence(index, path) checks order and exhaustion. Never record live executions.

Use a separate development stdio entry, with tools/list and tools/call over the MCP SDK. selectTools(catalog, allowlist) -> Tool[] intersects explicit host identities, effect declarations and strict schemas. Begin with self commands and self describe. Map tool IDs to typed calls, never shell strings. Recheck policy and consent at invocation. Do not cache grants across calls. Reject unsupported requests and redact failures.

Host queries carry no addon Grant or Consent, so the prototype owns its permission: the development entry takes a grants file (`{ "version": 1, "tools": [...] }`) and reads it on every call, never caching it. A missing file argument, an unreadable or malformed file, or a tool it does not name is `AUTH/CAPABILITY_DENIED`, without prompting. A granted call then goes to the host query, which validates the policy again. The shipped engine and policy schema are unchanged. A local transport avoids a deployed network service.

### Planned pipeline

```mermaid
flowchart TD
  A["P: Decode fixture or tool request"] --> B{"D: Check version or permissions"}
  B -->|accepted| C["E: Use memory ports or approved host query"]
  C --> D["P: Compare trace or validate output"]
  B -->|rejected| F["F: Stop without fallback"]
  C -->|failure| F
```

### Failure mapping

| Condition | Code or surface | Exit | Human diagnostic |
| --- | --- | --- | --- |
| Invalid fixture or drift | replay tooling | 1 | first field path |
| Denied query | AUTH/CAPABILITY_DENIED | host 3 | sanitized MCP tool error |
| Invalid arguments | VALIDATION/SCHEMA_VALIDATION_FAILED | host 2 | sanitized protocol error |

CLI failures use the v1 JSON error envelope with the same code and no raw cause. Tooling reports use their own process status outside CLI stdout. MCP errors do not terminate the stdio session.

### Boundaries and evidence

Generate reordered traces and malformed requests, repeat runs with real I/O traps, exercise a local stdio client and compare authorized output with @REQ-DIAG-02. Add PT-BR @REQ-REPLAY-01 and @REQ-MCP-02 to the experimental suite.

No public SDK changes. Preserve package boundaries and lazy boot. Development tooling stays outside shipped entry points. No FCIS exceptions.

## Risks / Trade-offs

A read may trigger incidental writes → use only the query path verified in change 05 and instrument filesystem access.

## Migration Plan

Run synthetic replay independently, then enable the stdio prototype explicitly. Remove both development entry points to roll back. No migration of user data.
