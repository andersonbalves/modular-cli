# Design

## Context

Root ADR 0003 decided per-platform runtime packages as optional dependencies and a launcher installed by the user's npm; root ADR 0004 decided the CLI home layout, shims and atomic self-update with a pointer file. `engine-host` and `addon-lifecycle` already use locks, atomic writes and pointer files (`addons/current`), and the npm path is injected. Decisions taken while exploring: five platforms, `PATH` integration with consent in a TTY, internal packages published as dependencies of `cli`. Motivation: see proposal.md.

## Goals / Non-Goals

**Goals:**

- After the first run, no command depends on the user's Node.js or npm.
- An update can be interrupted at any point without breaking the installation.
- The same versions/pointer mechanism as the addon home (one pattern to test).

**Non-Goals:**

- Verifying darwin/windows/linux-arm64 behavior by execution in this change (no runners); structural tests only.

## Decisions

### D1. Runtime build tooling

`app/core/packages/runtime/` holds `build-runtimes.mjs` (tooling script, outside FCIS layers like other scripts) that, for the version in `packages/cli/package.json` `modularCli.nodeVersion`:

1. downloads `SHASUMS256.txt` and `SHASUMS256.txt.sig` from the official Node.js distribution, verifies the signature with the release keys vendored in `packages/runtime/keys/` (refreshed by a documented task), and the five archives against the checksums;
2. extracts only `node` (`node.exe`), `lib/node_modules/npm` (`node_modules/npm` on Windows) and `LICENSE`;
3. writes `runtime.json` and a `package.json` with `name`, exact version (= cli version), `os`, `cpu`, `files`;
4. outputs `dist/runtime-<os>-<cpu>/` ready for `npm publish`.

Archives are cached in `packages/runtime/.cache/` (gitignored) keyed by checksum. Verdaccio's `max_body_size` is raised to fit the packages.

### D2. Launcher and bootstrap

```mermaid
flowchart TD
  S[/launcher start: global @modular-cli/cli/] --> E1[E: resolve CLI home, read versions/current]
  E1 --> D1{active version exists and valid?}
  D1 -- yes --> E2[E: spawn runtime of active version with its entry, forward argv/stdio/env]
  E2 --> O[/exit with child code/]
  D1 -- no --> E3[E: locate own runtime package for process.platform/arch]
  E3 -- missing --> F1[F: INTERNAL/UNSUPPORTED_PLATFORM]
  E3 --> E4[E: take self-update lock]
  E4 --> E5[E: copy runtime to runtime/node-ver.tmp then rename]
  E5 --> E6[E: copy own package tree to versions/cli-ver.tmp then rename]
  E6 --> E7[E: write shims]
  E7 --> E8[E: write versions/current, release lock]
  E8 --> D2{TTY and bin not on PATH and no marked block?}
  D2 -- yes --> E9[E: ask consent, edit profile or Windows user PATH]
  D2 -- no --> E10[E: print instructions to stderr when not on PATH]
  E9 --> E2
  E10 --> E2
```

The launcher entry is plain JavaScript with no dependencies beyond Node built-ins, so it runs on the user's Node (any version ≥ the documented minimum, checked first with a clear PT-BR message). Copying "own package tree" means the installed `@modular-cli/cli` directory with its resolved `node_modules` (engine, module-api, modules, sdk, tui-components, react, ink and third-party deps), so the active version is self-contained.

### D3. Version layout and pointer

```
versions/
  current            "0.2.0"
  0.1.0/  0.2.0/     each: node_modules/@modular-cli/cli/... + version.json { nodeVersion, entry, previous, channel }
runtime/
  26.15.0/           node, npm, runtime.json
```

`version.json` lets shims find the runtime without parsing `package.json`. Pointer replacement and leftover `.tmp` cleanup reuse the engine's generation helpers from `addon-lifecycle` (generalized into a `pointer-dir` adapter). Each running CLI process holds a shared lease for its version; retention takes an exclusive lease and rechecks the active pointer before deleting a version. If a lease cannot be acquired, retention leaves that version and its runtime intact and retries on a later successful update. Launcher and shims start a small guard script using the selected runtime. The guard acquires a shared version lease, rechecks the pointer, and only then imports the active entry in the same process. If a pointer change races startup, it retries before executing user code; a per-invocation marker distinguishes startup failure from a command that legitimately exits with the same code. This keeps the lease held by the actual running CLI even if the launcher process exits.

### D4. Shims

POSIX `bin/modular-cli` and Windows `bin/modular-cli.cmd` select the active runtime and invoke `bin/version-guard.cjs`. The guard takes a shared lease and verifies the pointer before importing the version's entry with its declared Node runtime. Each invocation creates an isolated marker directory under `locks/` so the shim can retry a startup race without repeating a command that has already started. Both shims preserve arguments and exit codes without relying on system Node. Templates are generated by a pure function and the POSIX shim is executable. The bootstrap copies the guard into `bin/` before publishing the active pointer.

### D5. PATH integration

Pure `profile-block.ts` builds the marked block per shell (`export PATH=...` for bash/zsh, `fish_add_path` for fish) and edits file content idempotently (insert if absent, remove on uninstall, never touch outside markers). Shell detection uses `$SHELL` basename; unknown shells get instructions only. Windows: the user `PATH` is read and written with `reg query`/`setx`-free PowerShell `[Environment]::SetEnvironmentVariable('Path', ..., 'User')`, adding/removing only the exact `bin` entry. Consent prompt uses `tui-components` only when TTY; otherwise instructions.

### D6. `self` commands

A `self-manager` module (commands under the reserved root `self`: `update`, `rollback`, `status`, `uninstall`) over a new module-api `installation` port implemented by the engine. `self update` pipeline:

```mermaid
flowchart TD
  I[/--version or --channel/] --> E0[E: take self-update lock]
  E0 -- held --> F0[F: CONFLICT/OPERATION_IN_PROGRESS]
  E0 --> E1[E: bundled npm view @modular-cli/cli dist-tags/versions]
  E1 -- unreachable --> F1[F: NETWORK/REGISTRY_UNAVAILABLE]
  E1 --> P1[P: resolve target]
  P1 -- unknown --> F2[F: NOT_FOUND/VERSION_NOT_FOUND]
  P1 -- same as active --> O0[/Ok up to date/]
  P1 --> E2[E: bundled npm install @modular-cli/cli@target --prefix versions/target.tmp]
  E2 --> E3[E: install runtime from optional dep if node version differs]
  E3 --> E4[E: run target --version with its runtime]
  E4 -- fails --> F3[F: INTERNAL/UPDATE_VERIFICATION_FAILED]
  E4 --> E5[E: rename tmp, write version.json/cmd, replace versions/current]
  E5 --> E6[E: retention cleanup, release lock]
  F1 & F2 & F3 --> C[E: remove tmp, release lock]
```

The npm install of the new version runs with `--ignore-scripts` (the CLI never needs install scripts) and with the user's npm configuration, like addon installs.

### D7. Internal package publication

`engine`, `module-api`, `addon-manager`, `config-manager`, `auth-manager`, `self-manager` and `runtime-*` are published with the same version as `cli` (fixed versioning across the core project). `cli` depends on them with exact versions. They remain internal by documentation and by the boundary gates (addons cannot depend on them); publication does not make them public contracts.

### D8. Bundled npm everywhere

The engine receives the npm path from the active version's runtime (`runtime/<ver>/` + npm cli). Development entries (`bin-dev.mjs`, acceptance test entry) keep injecting the system npm.

## Failure mapping

| Failure | Category / code | Exit | PT-BR message (hint) |
| :--- | :--- | :--- | :--- |
| No runtime package for platform | INTERNAL / UNSUPPORTED_PLATFORM | 1 | `Plataforma <os>-<cpu> não suportada.` (lists supported) |
| User Node too old for the launcher | INTERNAL / LAUNCHER_NODE_TOO_OLD | 1 | `O Node.js <v> é antigo demais para instalar a CLI.` (`Use Node.js >= <min>.`) |
| Bootstrap cannot write the CLI home | INTERNAL / CLI_HOME_UNAVAILABLE | 1 | engine-host message |
| Concurrent update/bootstrap | CONFLICT / OPERATION_IN_PROGRESS | 5 | addon-lifecycle message |
| Registry unreachable | NETWORK / REGISTRY_UNAVAILABLE | 6 | addon-lifecycle message |
| Unknown target version | NOT_FOUND / VERSION_NOT_FOUND | 4 | `A versão <v> não existe no canal <c>.` |
| New version fails verification | INTERNAL / UPDATE_VERIFICATION_FAILED | 1 | `A nova versão não pôde ser verificada; a versão atual foi mantida.` |
| No previous version | NOT_FOUND / NO_ROLLBACK_AVAILABLE | 4 | `Não há versão anterior para restaurar.` |
| Uninstall without `--yes` headless | VALIDATION / CONFIRMATION_REQUIRED | 2 | `Confirme com --yes.` |
| Profile not writable | INTERNAL / PROFILE_UPDATE_FAILED (warning on first run, error on uninstall) | 1 | `Não foi possível alterar <arquivo>.` (instructions printed) |
| Runtime checksum/signature mismatch (build) | build failure | — | names the archive |

## Lazy-loading impact

The launcher is a separate tiny entry; on delegation it loads nothing but `node:child_process` and reads two files. The active version's boot is unchanged. `self-manager` and its engine adapters load only for `self` commands.

## Test strategy

- **Unit / property:** target resolution, retention set, shim templates for both platforms (paths with spaces, quoting), profile block insert/remove idempotence (property: editing then removing restores the original content byte-for-byte), shell detection, runtime `package.json` generation for all five platforms.
- **Integration (linux-x64, temp CLI home, Verdaccio):** pack and publish runtime + cli + internal packages to Verdaccio; `npm i -g --prefix <tmp>` and first run (bootstrap, shims, pointer); run the shim with a `PATH` without node; kill during bootstrap and during update; concurrent updates; update 0.1.0 → 0.2.0 (fixture releases), rollback, retention; running command keeps its version across two updates and its version is collected on a later update after exit; addon installed with the bundled npm.
- **Structural (all platforms):** each runtime tarball has exactly the expected entries and `runtime.json`; `.cmd` shim text checks.
- **Build:** tampered archive and bad signature fixtures make the build fail.
- **Acceptance (PT-BR):** `primeira-execucao.feature`, `atualizacao.feature`, `desinstalacao.feature` (linux only). Each scenario is tagged with the requirement it proves (`@REQ-INSTL-NN`, `@REQ-UPD-NN`); requirements without an acceptance scenario are proven by the tests below.
- **Traceability (requirements without an acceptance scenario):**
  - REQ-INSTL-03 (shims, no system Node): `packages/engine/src/adapters/outbound/shims.test.ts` runs the POSIX shim with a `PATH` that has no `node`.
  - REQ-UPD-02 (concurrency, interruption): `packages/engine/src/application/self/flows/update/update.flow.test.ts` (concurrent update rejected; staging left by a killed download removed by the next update).
  - REQ-UPD-04 (retention, leases): `update.flow.test.ts` (a version leased by a running command survives later updates), `packages/engine/src/adapters/outbound/versions-fs.test.ts` and `packages/engine/src/domain/self/update-plan.test.ts`.
  - REQ-UPD-05 (incompatible addon warning): `packages/engine/test/addon-sdk-compatibility.test.ts`.

## Risks / Trade-offs

- [Four platforms are not executed in tests] → structural tests now; ROADMAP item to add CI runners; Windows-specific risks (locks, renames, `.cmd` quoting) were designed for but remain unproven.
- [Runtime packages are tens of MB each per release] → only the platform's package is downloaded by users; registry storage grows per release; retention on the registry side is an operational concern.
- [Editing user shell profiles] → consent, marked block, idempotent edits, removal on uninstall, property test of restore.
- [Vendored Node release keys go stale] → task to refresh keys; build fails closed on unknown signer.
- [User Node too old to run the launcher] → minimum checked first with a clear message; launcher uses only long-stable built-ins.
- [Fixed versioning of internal packages couples releases] → intended: they ship as one product.

## Migration Plan

Developer CLI homes created by earlier changes have `addons/`, `state/` and `config.yaml` but no `versions/`; the first run of the launcher bootstraps around them without touching them. `task cli` keeps using the development entry and the system Node.
