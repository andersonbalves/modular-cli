# Tasks

Runs after changes 1–7 are implemented and archived, so the skill describes what exists.

## 1. TypeScript skill

- [x] 1.1 Update `flow-first-fcis-typescript/SKILL.md` and `references/build-and-gates.md`: TS 7 without compiler API, oxfmt/oxlint, boundary checker from root ADR 0007, coverage thresholds; verify no mention of ESLint or Prettier remains (`grep`), except as rejected alternatives (ADR 0007 keeps dependency-cruiser as the boundary checker)
- [x] 1.2 Update `references/cli-commander-and-ink.md` for the two-stage lazy loading and the single React/Ink instance as implemented
- [x] 1.3 Write `references/workspace.md` (D2) and link it from `SKILL.md`
- [x] 1.4 Update references to replaced tools in `flow-first-fcis`, `fcis-review` and `fcis-openspec`

## 2. Addon skill

- [x] 2.1 Write `modular-cli-addon/SKILL.md` (frontmatter with triggers, workflow, contract map, checklist) following the writing-for-agents guidance
- [x] 2.2 Write the references in D1 from `openspec/specs/` and the implemented code, linking each section to its requirement IDs
- [x] 2.3 Add a rule to `openspec/config.yaml` (tasks) requiring changes that modify `sdk` or `tui-components` specs to update `modular-cli-addon`; the user applies config changes

## 3. Verification

- [x] 3.1 D3: run a fresh agent session with only the repository and the skills to create addon `hello` in `app/addons-examples`; record the prompt, the result, `task check` output and the run through `MODULAR_CLI_DEV_ADDONS`; fix skill gaps and repeat until it passes
- [x] 3.2 Run `fcis-review` on the generated addon; record findings; no blocking finding remains
- [x] 3.3 Remove the verification addon or keep it as an example (decide with the user): kept as the minimal example

## 4. Roadmap

- [x] 4.1 Update `ROADMAP.md`: `addon-authoring-skills` status

## Workflow follow-up

- Run `openspec validate addon-authoring-skills --strict` before applying.
- Archive with `skip_specs: true` (no spec deltas).
