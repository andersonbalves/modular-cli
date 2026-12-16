# ADR 0011 — Flow directories and lazy adapter composition

- **Status** — accepted
- **Date** — 2026-12-16

## Context

`engine/src/application/admin-reads/list-addons.ts` mixed the read projection, the prepared handle registry and the write orchestration. `build-module-context.ts` chose the npm, manifest inspector, scaffold, session and installation adapters itself, through dynamic imports, although `cli/src/bootstrap/wire.ts` is the composition root (ADR 0002, ADR 0007). Lazy loading was preserved only by convention, and no check could tell an injected capability from an adapter the application selected.

## Decision

- **Flow directories.** A migrated flow lives in `application/<domain>/flows/<flow>/` with `flow.ts` (entry), `flow.mmd` (pipeline) and a `README.md` whose traceability table links the tests. The addon installation entry (`application/addons/flows/install/`) is the pilot. The `flow-navigation` check of `pnpm run boundaries` reports a missing entry, diagram or README and any stale link, and reads only the flows listed in `migratedFlows` (`app/core/boundaries.config.ts`). Legacy flows keep their layout until they are migrated.
- **Read, registry and write apart.** `listAddons` stays a pure projection; `addons/prepared-handles.ts` owns handle ids, ownership and single-run cleanup; `addons/addon-admin.ts` orchestrates writes and delegates installation to the pilot flow.
- **Lazy composition.** The application receives concrete adapters as capabilities (`AdapterProviders` in `engine/src/ports.ts`). `engine/src/bootstrap/deferred-providers.ts` builds deferred providers that load their adapter on first use, memoized per invocation when the load succeeds; `cli/src/bootstrap/wire.ts` passes them to `createEngine`. There is no container and no service locator: each capability is a named field.
- **Enforcement.** `composition-lazy-adapters` fails a static import, dynamic import or re-export of `adapters/outbound/` from migrated application code, following re-export chains with cycle protection, and prints the chain and the rule. Type-only references stay valid; tests are exempt.
- Outbound adapters are grouped by capability (`filesystem/`, `registry/`, `inspection/`).

## Consequences

- Warm `--help` and `--version` load none of the provided adapters; the module-load gate checks the built binary, and spy loaders check the wiring.
- Migrating another flow means moving it under `flows/`, adding its evidence, listing it in `migratedFlows` and widening the composition scope; until then the checks ignore it.
- Every new module port backed by a concrete adapter needs a provider field and a `wire.ts` change.

## Alternatives considered

- **A dependency injection container** — out of scope (proposal), and it hides which adapter a flow receives.
- **Checking the whole engine at once** — legacy flows such as `run-command` still import adapters directly; enabling the rule everywhere would have forced a single large migration.
- **dependency-cruiser rules alone** — it merges edges to the same module, so it cannot tell a re-export or a dynamic import from a type-only import, and it does not report re-export chains. The rule parses module records with `oxc-parser` instead.
