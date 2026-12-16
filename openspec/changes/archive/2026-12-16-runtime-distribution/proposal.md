# Proposal

## Why

Until now the CLI runs on whatever Node.js and npm the user has. Root ADRs 0003 and 0004 decided that each release pins its own runtime and installs itself into the CLI home with atomic self-update; without that, addon behavior varies per machine, addons are installed with arbitrary npm versions, and updating the CLI depends on the user's global npm.

## What Changes

- Publish one runtime package per platform, `@modular-cli/runtime-<os>-<cpu>` for `linux-x64`, `linux-arm64`, `darwin-arm64`, `darwin-x64` and `win32-x64`, built from official Node.js distributions verified with `SHASUMS256.txt` and its GPG signature, listed as `optionalDependencies` of `@modular-cli/cli` with `os`/`cpu` fields. The Node.js version is pinned per release.
- Turn the globally installed `@modular-cli/cli` into a launcher: on first run it bootstraps the CLI home (runtime in `runtime/<node-ver>/`, application in `versions/<cli-ver>/`, pointer `versions/current`, shims in `bin/` for POSIX shells and Windows `.cmd`); afterwards it delegates to the active version.
- Add `~/.modular-cli/bin` to the user's `PATH` with consent in a TTY (marked block in the shell profile, or the user `PATH` on Windows); without a TTY, print instructions.
- Add `self update [--version <v>] [--channel latest|dev]`, `self rollback`, `self status` and `self uninstall`, using the bundled npm and an atomic pointer switch, keeping the previous version and never touching `addons/`, `state/` or `config.yaml`.
- Install addons with the bundled npm instead of the system npm (system npm only in development).
- Publish `@modular-cli/engine`, `@modular-cli/module-api` and the modules as regular dependencies of `@modular-cli/cli`.
- Update root ADRs 0003 and 0004 and core ADR 0001.

## Capabilities

### New Capabilities

- `runtime-packaging`: how the pinned Node.js runtime is obtained, verified and distributed per platform.
- `cli-installation`: first-run bootstrap of the CLI home, launcher delegation, shims, `PATH` integration and uninstallation.
- `self-update`: updating, rolling back and inspecting the installed CLI versions.

### Modified Capabilities

- `addon-installation`: REQ-INST-13 uses the bundled npm (capability introduced by `addon-lifecycle`).

## Impact

- **Projects and packages:** `app/core`: new `packages/runtime/` build tooling and the five runtime packages (generated), `packages/cli` (launcher, bootstrap, `self` commands through a new `self-manager` module or the cli shell), `packages/engine` (versions, pointer, shims, profile editing adapters), publish configuration for `engine`, `module-api` and modules. `server/verdaccio` must accept packages of tens of MB.
- **Public contracts:** none for addons. The CLI home gains active use of `bin/`, `runtime/`, `versions/`.
- **User machine:** writes outside the CLI home only for the `PATH` block (with consent) and removes it on `self uninstall`.
- **Risk level:** critical (distribution, self-update, user shell profiles).
- **Testing limitation:** only `linux-x64` is executable in the current environment; the other four platforms get structural package tests and generated-shim tests until CI runners exist.
- **Non-goals:** Node.js SEA, native installers, code signing of binaries, delta updates, automatic background updates.
- **ADRs and docs:** root ADR 0003 (platform list, verification, testing limitation), root ADR 0004 (`PATH` integration with consent), core ADR 0001 (publication of internal packages); `GLOSSARY.md` (*Launcher*, *Shim*, *Runtime*, *Self-update* reviewed; *Channel* added); `ROADMAP.md`.
- **References:** GLOSSARY.md (Runtime, Launcher, Shim, Self-update, CLI home); root ADRs 0002, 0003, 0004; core ADRs 0001, 0002.
