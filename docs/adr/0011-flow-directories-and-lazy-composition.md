# ADR 0011 — Flow directories and lazy adapter composition

- **Status** — accepted (amended 2026-12-17)
- **Date** — 2026-12-16

## Context

`engine/src/application/admin-reads/list-addons.ts` mixed the read projection, the prepared handle registry and the write orchestration. `build-module-context.ts` chose the npm, manifest inspector, scaffold, session and installation adapters itself, through dynamic imports, although `cli/src/bootstrap/wire.ts` is the composition root (ADR 0002, ADR 0007). Lazy loading was preserved only by convention, and no check could tell an injected capability from an adapter the application selected.

## Decision

- **Flow directories and distinct filenames.** A migrated flow lives in `application/<domain>/flows/<flow>/` with a single `<name>.flow.ts` (entry), a matching `<name>.flow.mmd` (pipeline) and a `README.md` whose traceability table links the tests. Flow sources (`<name>.flow.ts`), flow diagrams (`<name>.flow.mmd`), module flow collections (`<module>.flows.ts`) and handler files (`<module>.handlers.ts`) carry distinct descriptive names within a project; the `flow-naming` check (REQ-GATE-17) rejects generic (`flow.ts`, `flow.mmd`, `flows.ts`, `handlers.ts`) and duplicate names. All six addon flows (`install`, `prepare`, `commit`, `addon-update`, `rollback`, `uninstall`) and `diagnostics/query` are listed in `migratedFlows` (`app/core/boundaries.config.ts`). The `flow-navigation` check of `pnpm run boundaries` reports a missing or ambiguous entry, missing diagram or README and any stale link, and reads only the flows listed in `migratedFlows`. Legacy flows keep their layout until they are migrated.
- **Read, registry and write apart.** `listAddons` stays a pure projection; `addons/prepared-handles.ts` owns handle ids, ownership and single-run cleanup; `addons/addon-admin.ts` orchestrates writes and delegates installation to `flows/install/install.flow.ts`.
- **Lazy composition.** The application receives concrete adapters as capabilities (`AdapterProviders` in `engine/src/ports.ts`). `engine/src/bootstrap/deferred-providers.ts` builds deferred providers that load their adapter on first use, memoized per invocation when the load succeeds; `cli/src/bootstrap/wire.ts` passes them to `createEngine`. There is no container and no service locator: each capability is a named field.
- **Enforcement.** `composition-lazy-adapters` fails a static import, dynamic import or re-export of `adapters/outbound/` from migrated application code, following re-export chains with cycle protection, and prints the chain and the rule. Its scope lists the migrated addon flows explicitly (`flows/(?:install|prepare|commit)/`) rather than inheriting every directory under `application/addons/flows/`, so moving legacy flows (`addon-update`, `rollback`, `uninstall`) into `flows/` stays separate from injecting their adapters. Type-only references stay valid; tests are exempt.
- Outbound adapters are grouped by capability (`filesystem/`, `registry/`, `inspection/`, `auth/`, `telemetry/`, `self/`); only shared adapters (`config-port.ts`, `shared-instance-hooks.ts`) remain at the root of `adapters/outbound/`.

## Consequences

- Warm `--help` and `--version` load none of the provided adapters; the module-load gate checks the built binary, and spy loaders check the wiring.
- Migrating another flow means moving it under `flows/`, adding its evidence, listing it in `migratedFlows` and widening the composition scope; until then the checks ignore it.
- Every new module port backed by a concrete adapter needs a provider field and a `wire.ts` change.

## Alternatives considered

- **A dependency injection container** — out of scope (proposal), and it hides which adapter a flow receives.
- **Checking the whole engine at once** — legacy flows such as `run-command` still import adapters directly; enabling the rule everywhere would have forced a single large migration.
- **dependency-cruiser rules alone** — it merges edges to the same module, so it cannot tell a re-export or a dynamic import from a type-only import, and it does not report re-export chains. The rule parses module records with `oxc-parser` instead.
