# Proposal

## Why

Developing an Addon, or a component of the CLI itself, means running the same command by hand after every rebuild. Node cannot unload an imported ES module, so a long-lived process cannot pick up new code. A watch mode that reruns the command whenever the code it loads changes closes the loop for Addon authors on the installed CLI and for contributors working on the CLI source. For contributors there is a second obstacle: the CLI consumes `sdk` and `tui-components` from the registry, so editing a component only shows up after publishing, and the rule that forbids `link:` across projects (REQ-DEV-02) blocks the natural local setup.

## What Changes

- Add a leading `--watch` flag (`modular-cli --watch <command...>`): a supervisor process that runs the command in a child process, watches the development Addon directories, and restarts the child when they change. Output of the child is untouched (stdout, stderr, TTY); the supervisor writes its status lines to stderr only.
- Refuse `--watch` in CI and when there is nothing to watch.
- Add the repository task `task dev:watch` that, from the CLI source, runs the TypeScript watchers of the projects and the supervised CLI together, so edits to `cli`, `engine`, modules, Addon examples and (when linked) `sdk`, `ui-core` and `tui-components` appear on the next restart.
- Add `task dev:link` and `task dev:unlink` (and `dev:link:status`) that point `app/core` and `app/addons-examples` at the local `app/api` packages and restore the registry versions, and keep one instance of `react`, `ink` and the shared packages while linked.
- **BREAKING** (internal) Change REQ-DEV-02: filesystem references across projects are allowed in the working tree while a development link is active, and are never committed. A pre-commit hook blocks staged references and the pre-push hook and CI re-check the committed content.
- The addon scaffold gets a `dev` script (`tsc --watch`) and README guidance for the two-terminal loop.
- Non-goals: hot module replacement or state-preserving reload, running Addon build scripts from the CLI, watching installed (non-development) Addons, a watch mode for the built-in module manifests (restart instead), remote or container workflows.

## Capabilities

### New Capabilities

- `watch-mode`: the supervised, restart-on-change run of a command: flag position, guards, what is watched, restart and failure behavior, signals and terminal restoration.

### Modified Capabilities

- `development-workflow`: REQ-DEV-02 allows uncommitted development links; new requirements for the link tasks, a single shared instance while linked, and the watch task (REQ-DEV-02, REQ-DEV-11, REQ-DEV-12, REQ-DEV-13).
- `quality-gates`: development links can never be committed (REQ-GATE-19).
- `command-dispatch`: the `--watch` flag is accepted only before the command (REQ-CMD-11).
- `addon-scaffolding`: the generated project has a watch script and instructions (REQ-SCAF-05).

## Impact

Risk level: **rules**. The supervisor spawns the same CLI entry with the same arguments and never through a shell; it adds no permission and no Addon contract. Affected projects: `app/core` (`cli` run-process and a watch flow, the development entry, `check-project-refs`, hooks, Taskfile), `app/addons-examples` and `app/api` (Taskfile watch tasks, the same check script and hooks), and the repository root (Taskfile, link state under `.user/`, root hook). New ADR 0017 (supervised restart over in-process reload; development links under a commit guard). Uses CLI, Host, Addon, Headless mode and TUI mode from GLOSSARY.md. Independent of the two other changes, but the showcase gallery is its main beneficiary.
