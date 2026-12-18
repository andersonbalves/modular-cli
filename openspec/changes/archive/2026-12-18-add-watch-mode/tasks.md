# Tasks

Independent of the other two changes; the showcase gallery is the best way to try it by hand. Work in `app/core` unless stated. Test first (Red -> Green -> Refactor), pure code before shell. Requirement IDs in brackets.

## 1. Spike and decisions

- [x] 1.1 Spike: with a small script, verify on Linux that a killed Ink child leaves raw mode on, that `SIGTERM` handling in the child restores the terminal, and that the supervisor's own restoration works; record the result in design.md D5 and the platforms the first release supports (Linux only: macOS and Windows cannot be validated, so they are out of scope). Verify the notes name the platform and the observed behavior.
- [x] 1.2 Write ADR 0017 "Supervised restart over in-process reload; development links under a commit guard" and add it to `docs/adr/README.md`; add Supervisor and Development link to `GLOSSARY.md`. Verify the docs link check passes.

## 2. Pure core (cli)

- [x] 2.1 Debounce and restart planning: events in, one restart decision out, first changed path kept [REQ-WATCH-03]. Failing tests first: `debounce.test.ts` and `debounce.pbt.test.ts` (a burst yields one restart; order independent of event spacing inside the window); verify.
- [x] 2.2 Signal and run state machine (`running`, `idle`, `stopping`) with the Ctrl+C rules and the double press window [REQ-WATCH-06, REQ-WATCH-04]. Failing tests first: `watch-state.test.ts` and `watch-state.pbt.test.ts` (never exits while a child runs; idle exits 0; every sequence ends in a defined state); verify.
- [x] 2.3 Watch plan from facts: roots from development directories and their package entries, extra roots, guards for CI and nothing to watch, argv minus `--watch` [REQ-WATCH-02, REQ-WATCH-05, REQ-CMD-11]. Failing tests first: `watch-plan.test.ts` (each guard scenario, entry resolution, `--watch` only when first); verify the guard failures use the new catalog codes.
- [x] 2.4 PT-BR status lines (restart, exit summary, waiting, polling warning) as pure functions [REQ-WATCH-01]. Failing test first: `watch-lines.test.ts`; verify.

## 3. Shell (cli)

- [x] 3.1 Adapters: recursive `fs.watch` with ignore rules and the polling fallback, process spawner and terminator (graceful then forced, process tree on Windows), terminal restoration, injected clock and timers [REQ-WATCH-02, REQ-WATCH-07, REQ-WATCH-09]. Failing tests first: `fs-watcher.int.test.ts` on a temporary directory, `spawner.int.test.ts` with a real child, polling with `MODULAR_CLI_WATCH_INTERVAL`; verify.
- [x] 3.2 The supervisor flow wiring pure core and adapters, and the child-side `SIGTERM` handler used under watch [REQ-WATCH-01, REQ-WATCH-03, REQ-WATCH-04, REQ-WATCH-08]. Failing tests first: `supervisor.int.test.ts` with fakes (restart, failure keeps watching, JSON stdout untouched) and `supervisor.process.int.test.ts` with a temporary development Addon rewritten between runs; verify the new run sees the changed summary.
- [x] 3.3 Hook into `runProcess` before the boot with `extraRoots` and `guardedRoots` options accepted only from development entries; `bin.ts` stays unchanged [REQ-CMD-11, REQ-DEV-12]. Failing tests first: `run-process.test.ts` (leading flag only, option absent from `bin.ts`, the policy-mention test of ADR 0009 still passes) and a module-load gate case (the supervisor loads no engine, react or ink); verify.
- [x] 3.4 Write `watch.flow.mmd` from design D3 (unique name, REQ-GATE-17) with its README traceability table; PT-BR Gherkin tagged `@REQ-WATCH-NN` for the guards and one restart via a temporary Addon; verify with `task core:acceptance` and `pnpm run evidence`.
- [x] 3.5 Run the core gates (`pnpm run check`) and record the commands and results.

## 4. Link tasks and commit guard (all projects)

- [x] 4.1 `check-project-refs --staged` reading the index relative to the repository root, and the active-link tolerance (warnings for recorded links, strict with `CI`) in all three project copies of the script [REQ-GATE-19, REQ-DEV-02]. Failing tests first: fixture-based tests for staged link, committed link, active link with and without `CI`, and the same findings from the hook and the manual command; verify in each project.
- [x] 4.2 Add the check at the pre-commit stage (staged) and keep it at pre-push in each project hook configuration, and a root-level pre-push re-check of pushed commits [REQ-GATE-19, REQ-GATE-02]. Failing test first: a hook configuration test per project; verify by staging a `link:` override in a scratch clone and seeing the commit blocked.
- [x] 4.3 Implement `dev:link`, `dev:unlink` and `dev:link:status` (marker-delimited overrides, saved files under `.user/`, hash check, refusal) as a script plus root Taskfile entries [REQ-DEV-11]. Failing tests first: a script test on a temporary copy (link, status, byte-equal unlink, refusal after a lockfile edit, idempotent link); verify `.user/dev-link.json` stays ignored by Git.
- [x] 4.4 Pass the linked package roots as `guardedRoots` from `bin-dev.mjs` and assert one `react` instance [REQ-DEV-12]. Failing test first: an integration test that renders a linked component through the development entry and fails on a second `react` load; verify.
- [x] 4.5 Update REQ-DEV-02 text in the isolation check (`scripts/verify-isolation.sh`) so it runs unlinked and fails when links are active; verify `task verify:isolation` refuses with links active and passes after unlink.

## 5. Watch task and scaffold

- [x] 5.1 `task dev:watch` (and per-project `watch` tasks): TypeScript watchers for `app/core` and `app/addons-examples`, for `app/api` only with active links, and the supervised development CLI with `MODULAR_CLI_HOME` set; clean shutdown of everything it started [REQ-DEV-13, REQ-DEV-08]. Failing test first: a script test with fake commands (links on and off, shutdown, message when `app/api` is not watched); verify by editing a component through the showcase gallery by hand and seeing it restart.
- [x] 5.2 Add the `dev` script and the two-terminal instructions to the scaffold output [REQ-SCAF-05]. Failing tests first: `plan-scaffold.test.ts` for the script and README text; verify with the generated-project acceptance script.
- [x] 5.3 Update the `modular-cli-addon` skill, `AGENTS.md` (running the CLI, link rules), `README.md`, `docs/ROADMAP.md` and `docs/ADDON_DISTRIBUTION.md` with the watch loop, polling variable and link tasks; verify the documented commands run as written.

## 6. Integration

- [x] 6.1 Run `task check` and `task verify:isolation` (unlinked) at the repository root; record the commands and results.
- [x] 6.2 By hand: `task dev:link`, `task dev:watch -- showcase gallery` (when the showcase exists, otherwise `hello`), edit a `tui-components` file and observe the restart, then `task dev:unlink` and confirm `git status` is clean.

## Workflow follow-up

- Create the branch from `origin/main` before applying, commit by task group, and open the PR after archiving (AGENTS.md).
- Archive the change after review and sync the specs.
