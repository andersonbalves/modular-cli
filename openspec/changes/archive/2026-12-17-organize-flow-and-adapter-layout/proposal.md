# Proposal

## Why

Flow files share generic names (`flow.mmd` 15 times, `flow.ts`, `flows.ts`, `handlers.ts` 7 times), which makes search, logs and reports ambiguous. `engine/adapters/outbound` holds about 25 production files at its root, and `application/addons` mixes flows with support files although ADR 0011 already defines `flows/<flow>/`.

## What Changes

- Name flow files `<name>.flow.ts` and `<name>.flow.mmd`, unique within a project; module flow collections become `<module>.flows.ts`; handler files become `<module>.handlers.ts`.
- Move the addon flows (`prepare`, `commit`, `update`, `rollback`, `uninstall`) to `application/addons/flows/<flow>/`, adding the missing diagrams and READMEs.
- Group `engine/adapters/outbound` into `auth/`, `telemetry/` and `self/`, next to `filesystem/`, `registry/` and `inspection/`.
- Add a gate that rejects generic or duplicated flow and handler names.
- No runtime behavior change.

## Non-goals

- Changing which tests must exist (see the change `require-test-twins`, which depends on this one).
- Injecting adapters into `update`, `rollback` and `uninstall` (lazy composition of those flows stays as it is).
- Renaming `index.ts` or `README.md`.
- Editing the vendored FCIS skills under `.agents/skills/` other than `modular-cli-addon`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `quality-gates`: adds the naming rule for flow and handler files (REQ-GATE-17).

## Impact

- Projects: `app/core` (engine, modules, scripts, gates, `bench/`, `experimental/`), `app/api` (gate script copy), `app/addons-examples` (handler files and gate script copy).
- Path-bound configuration: `boundaries.config.ts`, `evidence.config.ts`, `vitest.coverage.ts`, the `./telemetry-worker` export of the engine, traceability links, READMEs.
- Docs: ADR 0011 (amendment), `AGENTS.md`, `openspec/config.yaml`, `docs/ARCHITECTURE.md`, the `modular-cli-addon` skill.
- Public contracts (`sdk`, `tui-components`, manifest `apiVersion`): unchanged. Published addons are unaffected.
- Risk level: rules (internal layout), with a distribution concern on the telemetry worker path.
