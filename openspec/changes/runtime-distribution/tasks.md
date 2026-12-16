# Tasks

All tasks are in `app/core` unless noted. Each task starts with the failing test it names. Only `linux-x64` is executed end to end; other platforms get structural tests.

## 1. Runtime packages

- [x] 1.1 REQ-RT-02: add tampered-archive and bad-signature fixtures with failing build tests; implement download, signature and checksum verification in `packages/runtime/build-runtimes.mjs` with vendored keys and a `task runtime:refresh-keys`
- [x] 1.2 REQ-RT-01/03: failing structural tests for the five generated packages (entries, `os`/`cpu`, exact version, `runtime.json`); implement extraction and package generation
- [x] 1.3 REQ-RT-04: failing test for Node version drift between `cli` and runtime packages; implement the check in the release build
- [x] 1.4 Raise Verdaccio `max_body_size` in `server/verdaccio/config.yaml`; verify publishing a runtime package succeeds

## 2. Engine domain and adapters

- [x] 2.1 REQ-UPD-01/04/06: failing unit tests for target resolution (version, channel, unknown, same as active) and retention set including in-use versions; implement in `domain/self/`
- [x] 2.2 REQ-INSTL-03: failing text tests for POSIX and `.cmd` shim templates (spaces, quoting, `%*`, exit code); implement pure shim rendering
- [x] 2.3 REQ-INSTL-04/05: failing unit and property tests for profile blocks (bash, zsh, fish; idempotent insert; remove restores original); implement `profile-block.ts`; failing integration test for the Windows user PATH command builder (text only)
- [x] 2.4 Generalize the generation/pointer helpers from `addon-lifecycle` into a `pointer-dir` adapter used by both addon generations and versions; failing tests reused from both
- [x] 2.5 D8 / REQ-INST-13 (modified): failing test that the engine uses the injected bundled npm path in installed mode and the system npm only in development entries; implement wiring

## 3. Launcher and bootstrap

- [x] 3.1 REQ-RT-01 and launcher Node check: failing tests for unsupported platform and too-old Node messages; implement the dependency-free launcher entry
- [x] 3.2 REQ-INSTL-01: write the bootstrap `flow.mmd` + README from D2; failing integration tests (first run creates runtime, version, shims, pointer; killed before pointer restarts cleanly; `--ignore-scripts` install works); implement
- [x] 3.3 REQ-INSTL-02/03: failing integration tests (delegation forwards argv, stdio, env and exit code; newer active version wins; shim runs with no `node` on `PATH`); implement
- [x] 3.4 REQ-INSTL-04: failing tests for consent flow in TTY (accept, decline, already configured) and instructions without TTY; implement

## 4. Self-update

- [x] 4.1 Create `self-manager` module and module-api `installation` port; add to all policies' module lists and `builtin-manifests.json`
- [x] 4.2 REQ-UPD-01/02: write the update `flow.mmd` + README from D6; failing integration tests with fixture releases 0.1.0 and 0.2.0 on Verdaccio (update, up to date, verification failure, killed during download, concurrent update, running command keeps its version across two updates); implement
- [x] 4.3 REQ-UPD-03/04: failing tests for rollback, status and retention (including deferred collection of versions in use and later cleanup); implement
- [x] 4.4 REQ-UPD-05: failing test for the first-run incompatible-addon warning after update; implement
- [x] 4.5 REQ-INSTL-05: failing tests for uninstall (confirmation, keeps user data, `--purge`, profile block removed); implement
  - Implemented without a Windows run: `self uninstall` removes the bin directory from the Windows user `PATH` before deleting files, and aborts (`PATH_UPDATE_FAILED`) if that fails. Not yet verified on Windows. Redirector in `~/.local/bin` is a possible future replacement (ADR 0004, item 7).

## 5. Publication

- [x] 5.1 D7: configure publication of `engine`, `module-api`, modules and runtime packages with fixed versioning; failing test that `cli` depends on them with exact versions and that the published `cli` tarball excludes `dev/`
- [x] 5.2 Add `task release:dev` publishing runtime packages, internal packages and `cli` to Verdaccio; verify `npm i -g @modular-cli/cli@dev --prefix <tmp>` and first run on linux-x64

## 6. Acceptance

- [x] 6.1 Write `primeira-execucao.feature`, `atualizacao.feature`, `desinstalacao.feature` (PT-BR, linux only) and make them pass against packages published to Verdaccio

## 7. Documentation, ADRs and roadmap

- [x] 7.1 Check root ADRs 0003/0004 and core ADR 0001, updated with this change, against the implementation; update `GLOSSARY.md` (*Channel*; review *Launcher*, *Shim*, *Runtime*, *Self-update*)
- [x] 7.2 Write the PT-BR install guide in `docs/` (npm install, first run, PATH, self update, uninstall) and README/AGENTS for `self-manager` and `runtime`
- [x] 7.3 Update `ROADMAP.md`: `runtime-distribution` status

## 8. Gates

- [x] 8.1 Run `task check` in `app/core`, the structural runtime tests for all platforms, and the linux acceptance suite with Verdaccio up; record the exact commands and results in this change

## Workflow follow-up

- Run `openspec validate runtime-distribution --strict` before applying.
- Archive only after `addon-lifecycle` is archived (the `addon-installation` MODIFIED delta needs its base spec).
