# modular-cli

## OpenSpec apply workflow

When applying an OpenSpec change (`openspec-apply-change`, `opsx apply`), follow this process. It overrides the generic skill defaults.

1. **Before starting**: fetch the remote and create a feature branch from the remote `main` (`git fetch origin && git switch -c <type>/<change-id> origin/main`). Never apply a change directly on `main`.
2. **During apply**: make atomic commits whenever possible (one task, or one coherent group of tasks, per commit), following Conventional Commits as in the existing history.
3. **After archiving the change**: commit every pending change (including the archive and the spec sync), push the branch and open a PR targeting `main` (`gh pr create --base main`). A branch created from `origin/main` tracks it, so push with the branch named on both sides: `git push -u origin <branch>:<branch>`.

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

## Running heavy suites

The full suites (`pnpm run check`, `test:coverage`, `task check`, `task verify:isolation`, the acceptance run) start many processes: nested vitest runs, built CLI binaries and launcher chains. Run each one inside a memory cap and on 4 CPUs, one at a time, in the background with its output in a log:

```sh
systemd-run --user --wait --pipe --same-dir -E PATH="$PATH" -E HOME="$HOME" \
  -p MemoryMax=10G -p MemorySwapMax=0 taskset -c 0-3 pnpm run check > "$LOG" 2>&1
```

- The cap turns a runaway into an `oom-kill` of that command, and the summary prints `Memory peak`. Without it, a runaway exhausts RAM and swap and freezes the whole WSL VM, and the agent just looks hung. A full `pnpm run check` in `app/core` peaks around 1 GB; much more means something is spawning without bound.
- 4 CPUs keeps a few tests that wait with a fixed `setTimeout` (`InstallProgressView`, the `manifest-inspector` timeout) stable; at full parallelism they flake.
- To find a runaway, run one vitest project at a time (`pnpm exec vitest run --maxWorkers=2 --project <name>`) under the cap and take `ps -eo pid,ppid,rss,args` snapshots while it runs. A chain of identical commands whose parent PIDs link one to the next is the signature.

## Running the CLI

`task cli -- <args>` builds `app/core` and runs the CLI with `MODULAR_CLI_HOME=.user/.modular-cli` (for example `task cli -- --help`).

`task dev:watch -- <args>` rebuilds on change and reruns the command under the watch supervisor (`modular-cli --watch`, leading flag only; ADR 0017). Editing `app/api` shows up only while a development link is active: `task dev:link` before, `task dev:unlink` after. **Link rules:** a link is working-tree only and never committed (the pre-commit and pre-push hooks and CI refuse it); `task dev:unlink` must run before `task dev:sync-api`, `task verify:isolation` and any commit that touches a lockfile, and it refuses when a lockfile changed since linking. `MODULAR_CLI_WATCH_INTERVAL=<ms>` switches the supervisor to polling. The development entry always hands the supervisor extra roots (the `dist` of the Host packages), so `task dev:watch` starts even without `MODULAR_CLI_DEV_ADDONS`; the `NOTHING_TO_WATCH` guard fires only on the published `modular-cli`. Package-level guides: `app/core/packages/{cli,engine,module-api}/AGENTS.md` and `app/core/acceptance/AGENTS.md`.
