# 0001. Package boundaries of the core project

- Status: accepted
- Date: 2026-12-11

## Context

The core project is the CLI itself: the entry point users run, the implementation of the public contracts, and the built-in features that need privileged access (managing addons and configuration). Addons must never reach these internals, and built-in features should be as decoupled from the implementation as addons are.

## Decision

The project contains these packages:

| Package | Folder | Role |
| :--- | :--- | :--- |
| `@modular-cli/cli` | `packages/cli` | The shell users enter through (bin `modular-cli`). Bootstrap and wiring, Commander program, TUI shell, top-level safety net. No domain logic. |
| `@modular-cli/engine` | `packages/engine` | Implementation of the platform: addon registry and loading, trust and permissions, the process port adapter (root ADR 0022), addon home and installer, configuration, themes, telemetry outbox. Full FCIS project (`domain/`, `application/`, `adapters/`). |
| `@modular-cli/module-api` | `packages/module-api` | Privileged contract for modules: a module context that extends the public `AddonContext` with administration ports (addons, settings, catalog). Contract-only. |
| `@modular-cli/<module>` | `packages/modules/*` | Modules: built-in, privileged addons (`addon-manager`, `config-manager`, `auth-manager`, `self-manager`). Each module is its own FCIS project. |
| *(build tooling)* | `packages/runtime` | Not a package: generates the `@modular-cli/runtime-<os>-<cpu>` packages from the official Node.js distribution. Outside the dependency rules below. |

Dependency rules (enforced by the boundary checker, root ADR 0007):

```text
cli        -> engine, module-api, modules/*, sdk, tui-components   (wiring only)
engine     -> sdk, module-api
module-api -> sdk
modules/*  -> module-api, sdk, tui-components
```

1. **Modules never import `engine`.** They see the platform only through `module-api`, the same way addons see it only through `sdk`. The engine implements `module-api` and the cli wires it.
2. **`engine` never imports `cli` or modules.** Modules are discovered through the official catalog and loaded with the same two-stage pipeline as addons (root ADR 0002).
3. **`cli` holds no business rules.** It exists to keep the entry point thin and to mark, in the structure, where the user enters.
4. **`engine`, `module-api` and the modules are internal.** Addons must not depend on them. They are published to the registry with the same version as `cli` (fixed versioning across the core project), because `cli` depends on them with exact versions and is installed with npm; publication does not make them public contracts.

## Consequences

- A module could become an external addon (or the reverse) by changing which contract it depends on, without touching the engine.
- Privileged operations are visible in one place (`module-api`), which simplifies security review.
- Wiring all packages in `cli` concentrates composition in `bootstrap/`, the only place allowed to know every concrete implementation.

## Alternatives considered

- **Merge `module-api` into `engine`.** Rejected: modules would gain access to engine internals.
- **Merge `cli` into `engine`.** Rejected: loses the explicit, thin entry point and mixes wiring with implementation.
- **Name `engine` `core` or `definitions`.** Rejected: `core/core` is redundant, and `definitions` suggests a types-only package.
