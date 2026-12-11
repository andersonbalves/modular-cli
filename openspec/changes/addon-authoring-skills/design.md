# Design

## Context

The FCIS skills (`flow-first-fcis`, `flow-first-fcis-typescript`, `fcis-review`, `fcis-openspec`) are generic; `flow-first-fcis-typescript` names ESLint and dependency-cruiser and assumes one package per project. The addon contract and toolchain are defined by changes 1–7 and, by the time this change runs, implemented. Motivation: see proposal.md.

## Goals / Non-Goals

**Goals:**

- An agent with only this repository and the skills can create a correct addon from scratch.
- No skill contradicts the toolchain or contract actually in the repository.

**Non-Goals:**

- Duplicating the generic FCIS rules inside the new skill.

## Decisions

### D1. Layering of skills

`modular-cli-addon` is a product layer over `flow-first-fcis-typescript` (language layer) over `flow-first-fcis` (rules). Its `SKILL.md` tells the agent to load those first and only adds what is specific to this CLI. Structure:

```
.claude/skills/modular-cli-addon/
  SKILL.md                     when to use, workflow, contract map, checklist
  references/
    contract.md                manifest, commands, loaders, resolveMode, namespace, permissions
    errors-and-output.md       CliError, categories, exit codes, envelope, human output
    ports.md                   config, logger, telemetry spans, auth.fetch, what is not available
    testing.md                 sdk/testing, runCommand, captures, HTTP stub, ink-testing-library
    tui.md                     tui-components, tokens, keymap, error boundary
    distribution.md            peer deps, no install scripts, versions and apiVersion, catalog and trust, consent
    dev-loop.md                MODULAR_CLI_DEV_ADDONS, task cli, Verdaccio publish and install
```

Content is derived from the archived specs in `openspec/specs/` and the implemented code, with links to them, so updates follow the specs.

### D2. Workspace profile in the TypeScript skill

A new `references/workspace.md` in `flow-first-fcis-typescript` covers independent pnpm projects with several packages: FCIS layers per package, package dependency matrix enforced by the boundary checker, per-project gates (oxfmt, oxlint, `tsc` 7, Vitest coverage, boundaries), Task + prek wiring, and cross-project consumption through a registry. `build-and-gates.md` replaces ESLint/Prettier/dependency-cruiser with the tools chosen in `workspace-foundation` (root ADR 0007).

### D3. Verification by use

The change is verified by a fresh agent session that receives only "create an addon `hello` with a headless and a TUI command" and the repository; the result must pass `task check` in `app/addons-examples` and run through `MODULAR_CLI_DEV_ADDONS`. Gaps found become skill edits before archiving. A `fcis-review` pass over the generated addon must report no blocking findings.

## Risks / Trade-offs

- [Skill drifts from the contract after later changes] → references link to specs; changes that modify `sdk` specs add a task to update the skill (added to `openspec/config.yaml` rules by this change).
- [Agents load the generic skill only] → the new skill's description names the triggers (addon, modular-cli, manifest, `defineCommand`).

## Migration Plan

Documentation only; no rollback concerns.
