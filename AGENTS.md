# modular-cli

## OpenSpec apply workflow

When applying an OpenSpec change (`openspec-apply-change`, `opsx apply`), follow this process. It overrides the generic skill defaults.

1. **Before starting**: fetch the remote and create a feature branch from the remote `main` (`git fetch origin && git switch -c <type>/<change-id> origin/main`). Never apply a change directly on `main`.
2. **During apply**: make atomic commits whenever possible (one task, or one coherent group of tasks, per commit), following Conventional Commits as in the existing history.
3. **After archiving the change**: commit every pending change (including the archive and the spec sync), push the branch and open a PR targeting `main` (`gh pr create --base main`).

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues for `andersonbalves/modular-cli`, using the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses the five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one root `GLOSSARY.md` and one `docs/adr/`, shared by every workspace. See `docs/agents/domain.md`.

### Flow and handler naming

This project's naming convention overrides the generic `flow.mmd` (and `flow.ts`, `flows.ts`, `handlers.ts`) filenames in the vendored FCIS skills: always use distinct descriptive names (`<name>.flow.ts`, `<name>.flow.mmd`, `<module>.flows.ts`, `<module>.handlers.ts`), unique within each pnpm project (ADR 0011, REQ-GATE-17, enforced by `pnpm run boundaries`).

### Test filenames

Every source file with behavior under `packages/*/src` has a unit twin `<name>.test.ts(x)` beside it. Other suites declare their type: `.int.test`, `.pbt.test` (the only test files importing `fast-check`), `.contract.test`, `.gate.test`; `.integration.test`, `.registry.test` and `.spec.test` are not used (ADR 0015, REQ-GATE-13/18, enforced by `pnpm run evidence`).

## Running the CLI

`task cli -- <args>` builds `app/core` and runs the CLI with `MODULAR_CLI_HOME=.user/.modular-cli` (for example `task cli -- --help`). Package-level guides: `app/core/packages/{cli,engine,module-api}/AGENTS.md` and `app/core/acceptance/AGENTS.md`.
