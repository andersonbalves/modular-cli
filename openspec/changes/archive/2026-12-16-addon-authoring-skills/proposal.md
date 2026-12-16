# Proposal

## Why

After changes 1–7 the repository has a stable addon contract, toolchain and distribution flow, but the agent skills still describe a generic TypeScript setup (ESLint, Prettier, dependency-cruiser, single-package layout) and nothing teaches an agent how to write an addon for this CLI. Maintainers and agents working on `app/addons-examples` need guidance that matches what was actually built.

## What Changes

- Add a project skill `modular-cli-addon` in `.claude/skills/` for writing addons: SDK contract (manifest, `defineAddon`/`defineCommand`, lazy loaders, `resolveMode`, namespace and permissions), `CliError` and the envelope, ports (config, logger, telemetry with spans, `auth.fetch`), `@modular-cli/sdk/testing`, `tui-components`, policy and trust as seen by an addon, distribution rules (peer dependency on the SDK, no install scripts, `--legacy-peer-deps`), development loop with `MODULAR_CLI_DEV_ADDONS`, and testing against Verdaccio.
- Update `flow-first-fcis-typescript`: TypeScript 7 (no compiler JS API), oxlint/oxfmt instead of ESLint/Prettier, the boundary checker chosen in `workspace-foundation`, and a multi-package workspace profile (layout per package, gates per project, package boundary rules).
- Update cross-references in `flow-first-fcis`, `fcis-review` and `fcis-openspec` that mention the replaced tools.
- The skill stays in this repository only; `init addon` does not ship it.

## Capabilities

### New Capabilities

None (agent guidance only; no CLI behavior changes). The change sets `skip_specs: true`.

### Modified Capabilities

None.

## Impact

- **Files:** `.claude/skills/modular-cli-addon/` (new), `.claude/skills/flow-first-fcis-typescript/` (SKILL.md, `references/build-and-gates.md`, `references/cli-commander-and-ink.md`, new workspace reference), and any reference in the other FCIS skills to the replaced tools.
- **Projects:** `app/addons-examples` is used to verify the skill and keeps the resulting `hello` addon as the minimal example. Fixes found during verification: `ConfigField.secret` declared and preserved by the SDK (`app/api`; a non-boolean value is now rejected), and the `skills` view no longer handles `ctrl+c`.
- **Risk level:** trivial (documentation for agents).
- **Non-goals:** distributing the skill to external addon authors (template or SDK package); changing the SDK beyond the `ConfigField.secret` fix, or `init addon`.
- **References:** GLOSSARY.md; root ADRs 0001, 0002, 0007, 0009; core ADR 0002; specs from `sdk-foundation`, `engine-host`, `addon-lifecycle`.
