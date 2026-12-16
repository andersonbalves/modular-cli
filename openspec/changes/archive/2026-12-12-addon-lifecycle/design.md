# Design

## Context

`engine-host` reads the CLI home (lockfile reconciliation, manifest cache, policy, grants) and declares the module-api write operations without implementing them. Root ADRs 0002, 0004 and 0009 and core ADR 0001 apply; this change adds core ADR 0002 (staged install). Decisions taken while exploring: staged install with atomic commit, `--ignore-scripts` with a policy allowlist, npm runs with the user's own configuration, community grants limited by the community ceiling. Motivation: see proposal.md.

## Goals / Non-Goals

**Goals:**

- The active addon home is never observed half-changed, by this process or any other.
- Every write to the CLI home is atomic and serialized per resource.
- Modules stay thin: all effects live in the engine behind `module-api`.

**Non-Goals:**

- Parallel install of several specs in one transaction (one spec per command; `update` without argument runs one transaction for all).
- Garbage-collecting the npm cache.

## Decisions

### D1. Addon home generations with a pointer

```
addons/
  current                 "7"                (pointer file, replaced by tmp + rename)
  generations/6/          previous (rollback target) + state-before.json
  generations/7/          active: package.json, package-lock.json, node_modules/
  generations/8.tmp/      being prepared (uncommitted)
  manifest-cache.json
```

A transaction creates a uniquely numbered `generations/<n>.tmp/` by copying `package.json` and `package-lock.json` of the active generation, runs npm there, inspects, and on commit renames it to `<n>` and replaces `current`. Readers acquire a shared generation lease, then re-read the pointer and retry if it changed; they keep the lease until command end. Cleanup keeps the active and previous generations and removes older generations only after obtaining their exclusive lease. A process that dies releases its lease. Lease acquisition, pointer recheck, deletion and platform-specific file semantics must be tested across processes on supported Windows and Unix filesystems; if the lease cannot be acquired safely, retain the generation. The numbering and cleanup planner must distinguish pre-commit temporary cleanup from post-commit garbage collection.

- *Alternative:* rename `addons` ↔ `addons.next` (as first proposed). Rejected: two renames leave a moment with no `addons/`, and directory renames with open handles fail on Windows. The pointer makes the commit one file rename, the same mechanism as `versions/current` (ADR 0004).

### D2. Install pipeline

```mermaid
flowchart TD
  I[/spec, flags/] --> P1[P: parse spec]
  P1 -- invalid --> F1[F: VALIDATION/INVALID_INSTALL_SPEC]
  P1 --> D1{policy allows install / community?}
  D1 -- no --> F2[F: CONFLICT/ADDON_INSTALL_DISABLED or COMMUNITY_ADDONS_DISABLED]
  D1 -- yes --> E0[E: take addons lock]
  E0 -- held by live pid --> F3[F: CONFLICT/OPERATION_IN_PROGRESS]
  E0 --> E1[E: npm view versions + sdk peer ranges]
  E1 -- unreachable --> F4[F: NETWORK/REGISTRY_UNAVAILABLE]
  E1 --> P2[P: pick highest compatible version]
  P2 -- none --> F5[F: CONFLICT/NO_COMPATIBLE_VERSION]
  P2 --> E2[E: create generation tmp, npm install --ignore-scripts --legacy-peer-deps]
  E2 -- fails --> F6[F: NPM_FAILED / REGISTRY_UNAVAILABLE]
  E2 --> E3[E: inspect manifest in child process]
  E3 -- invalid --> F7[F: SDK validation code]
  E3 --> P3[P: trust tier + effective permissions from lockfile resolved host and policy]
  P3 --> D2{consent needed?}
  D2 -- yes --> E4[E: TUI consent screen or headless flags]
  E4 --> P4[P: decide grant]
  P4 -- refused --> F8[F: AUTH/CONSENT_REQUIRED]
  D2 -- no --> E5
  P4 --> E5[E: write commit journal, rename tmp, replace current, write state + cache entry, delete journal]
  E5 --> E6[E: npm rebuild installScripts if official]
  E6 --> E7[E: delete generations older than previous, release lock]
  E7 --> O[/Ok installed package info/]
  F3 & F4 & F5 & F6 & F7 & F8 --> C[E: remove generation tmp, release lock]
```

Version resolution uses `npm view <name>@<range> version peerDependencies --json`. A bare name means the unrestricted stable range, queried as `>=0.0.0`; an explicit range preserves npm semver prerelease rules, and a dist-tag resolves only its tagged version. The installed state records the original selector separately from the exact installed version so updates repeat the original range or re-resolve the tag. An existing state entry without a selector defaults to `*` with a warning. A prerelease host SDK must satisfy the declared peer range under standard npm semver rules; missing or invalid SDK peer ranges are incompatible. Test actual npm responses for one and multiple results, missing peers, `*`, dist-tags, explicit prereleases and a prerelease SDK; normalize all returned shapes before selection. Tarballs skip registry resolution, validate their staged SDK peer range and are not registry-update candidates.

### D3. Commit journal

Under the appropriate locks, before switching the pointer the engine atomically writes `locks/addons.journal` with the operation, target generation, complete desired state and cache, and any secret deletions. The journal contains no secret values. It records enough information to replay install, update, uninstall and rollback idempotently. Rename the staged generation when applicable, replace `current`, atomically apply state, cache and secret deletions, then remove the journal. If the pointer names the target, recovery repeats all post-pointer writes; otherwise it discards only the journal and uncommitted target, never a prior committed rollback target. Before the pointer switch no state, cache or secrets change. Uninstall takes `addons` then `secrets`; configuration secret writes take `config` then `secrets`, so secret read-modify-write cannot race with uninstall. Boot detects a journal without writing, suppresses grants and commands whose consistency cannot be established, and reports recovery required; a later writer acquires the required locks and recovers before doing new work. Test repeated recovery and process death at every journal, pointer and state/cache/secrets write boundary, including rollback and uninstall.

### D4. Inspection in a child process

`engine/adapters/outbound/manifest-inspector.ts` spawns the same Node binary with the shared-instance hooks preloaded (`--import`) and a small script that imports the staged package entry, validates it with the SDK and prints the cache entry JSON (or the error code) on stdout. Timeout 30 s (`INTERNAL/INSPECTION_TIMEOUT`); stderr is captured for the hint. The script receives paths as arguments and runs with the generation directory as cwd.

### D5. Install scripts allowlist

npm always runs with `--ignore-scripts`. After commit, if the addon is `official` and its catalog entry has `installScripts`, the engine runs `npm rebuild <names...> --foreground-scripts` in the new generation (scripts allowed only for this call). A rebuild failure keeps the commit (code is already active) and fails the command with `INTERNAL/INSTALL_SCRIPTS_FAILED`, hinting `addon rollback`.

### D6. npm client

`npm-client.ts` spawns the system `npm` (path injectable for `runtime-distribution`) with `--prefix <generation>`, `--ignore-scripts`, `--legacy-peer-deps`, `--save-exact`, `--no-audit`, `--no-fund`, plus `--registry` only when given. It does not set `--userconfig`, so the user's npm configuration applies. Exit codes and stderr patterns (`ENOTFOUND`, `ECONNREFUSED`, `ETIMEDOUT`, `E404`, `E401`) map to the failure table. The abort signal kills npm and its process group.

### D7. Locks

Use a process-held OS advisory lock for each resource, with a stable lock file that is never unlinked during normal acquisition or stale recovery. The OS releases ownership on process exit; metadata `{ pid, hostname, startedAt, command }` is diagnostic and never used as proof of ownership. A failed nonblocking acquisition returns `OPERATION_IN_PROGRESS` with the holder metadata when readable. An unlocked file with stale metadata can be reused only after acquiring the OS lock; simultaneous recoverers cannot remove a new owner's lock. Treat unreadable metadata and unsupported, remote, or unsafe locking semantics conservatively: fail closed with the lock path and a diagnostic instead of assuming the owner is dead. Select and verify an implementation supported by the release's Windows and Unix runtimes, document supported filesystems, and test independent processes, crash release and simultaneous stale recovery. Resources: `addons`, `config`, and `secrets`; take multiple locks in the total order `addons` → `config` → `secrets` and release in reverse. Generation reader leases use separate shared/exclusive OS locks with the same fail-closed rules.

### D8. Consent as a pure decision

`decide-consent.ts`: input (trust tier, declared, ceiling, existing grant, flags `trust`, `grantEnv`, interactive answer) → `Result<Grant, CliError>`. Official/builtin: no grant, no consent. Community: requires `trust`; grant = (`grantEnv` ∪ previous grant) ∩ declared ∩ community ceiling. Update keeps the previous grant and adds only what the flags or the TUI approve (REQ-INST-09).

### D9. Module-api write operations are two-phase

To let the TUI show the consent screen between inspection and commit, `AddonAdminPort` exposes `prepareInstall(spec, options) → ResultAsync<PreparedOperation>` (lock held, generation staged, inspection done), `commit(prepared, consent) → ResultAsync<InstalledPackageInfo>` and `abort(prepared)`, plus single-call `install`/`update` that run prepare → decide consent from flags → commit for headless use. The opaque prepared handle is bound to the owning command and is single-use; it carries the preview, target and lock ownership, rejects reuse or a different owner, and is aborted in command finalization. Abort is idempotent and removes only uncommitted staging. Cancellation before the pointer switch aborts; after the commit boundary recovery completes even if the command reports a post-commit failure. Update-all prepares one transaction for all registry addons and either commits all selected changes or none; a no-op writes nothing. Policy gates run before npm for known blocked packages, then trust and community policy are checked again using the staged lockfile origin before consent and commit. Headless output carries the preview without contaminating the JSON envelope; a community addon requires `--trust`, while only explicitly granted new env names are added and prior grants remain subject to declaration and ceiling.

### D10. Comment-preserving config edits

`yaml-editor.ts` uses the `yaml` document API: parse, `setIn(path, value)`, stringify, atomic write. Values are validated by the same decoders `engine-host` uses to read (no second schema). Secrets go to `state/secrets.json` with mode 0600 set at creation, never through the YAML path.

### D11. Module layout

```
packages/modules/addon-manager/src/
  domain/        install-spec.ts (parse), version-display.ts, scaffold/ (template model, file plan)
  application/   install.flow.ts, update.flow.ts, uninstall.flow.ts, rollback.flow.ts,
                 list.flow.ts, permissions.flow.ts, init-addon.flow.ts   (+ flow.mmd, README per flow)
  adapters/inbound/  manifest.ts (commands), handlers/*.ts
  tui/           ConsentView.tsx, InstallProgressView.tsx, InitAddonWizard.tsx, *.state.ts
  templates/     addon project files (rendered by domain/scaffold, written by the flow through module-api fs-free writer)
packages/modules/config-manager/src/  same layers: show, get, set, addon, reset flows + ConfigView
packages/engine/src/
  domain/install/      pick-version.ts, decide-consent.ts, plan-generation.ts, journal.ts
  application/addons/  prepare.flow.ts, commit.flow.ts, rollback.flow.ts, admin-writes.ts
  application/config/  set-setting.flow.ts, set-addon-setting.flow.ts, reset.flow.ts
  adapters/outbound/   npm-client.ts, manifest-inspector.ts, lock-file.ts, generations-fs.ts,
                       state-writer.ts, secrets-writer.ts, yaml-editor.ts
```

`init addon` writes files: since modules have no file-system port, `module-api` gains `scaffold.writeProject(dir, files) → ResultAsync` (refuses non-empty targets) implemented by the engine.

### D12. Development catalog and example addons

`packages/cli/dev/bin-dev.mjs` (not published) wires a development policy: catalog with `@modular-cli/addon-skills` and `@modular-cli/addon-devin`, `localhost:48873` trusted. `task cli` runs it with `MODULAR_CLI_HOME=.user/.modular-cli` and `NPM_CONFIG_USERCONFIG=.user/.npmrc`. Example addons are rewritten as FCIS projects:

- `addon-skills` (prefix `skills`): `install skill`, `list skill`, headless and TUI, no permissions.
- `addon-devin` (prefix `devin`): `devin sessions list` calling a configurable `baseUrl` through `auth.fetch`, declaring `auth: true`; until `auth-broker` it exercises the `AUTH/NO_SESSION` path.

## Failure mapping

| Failure | Category / code | Exit | PT-BR message (hint) |
| :--- | :--- | :--- | :--- |
| Spec not a name/range/tag or `.tgz` | VALIDATION / INVALID_INSTALL_SPEC | 2 | `Especificação de instalação inválida: <spec>.` (`Para diretórios locais use MODULAR_CLI_DEV_ADDONS.`) |
| Install disabled by policy | CONFLICT / ADDON_INSTALL_DISABLED | 5 | `A instalação de addons está desabilitada pela política da CLI.` |
| Community disabled by policy | CONFLICT / COMMUNITY_ADDONS_DISABLED | 5 | `Addons fora do catálogo estão desabilitados pela política da CLI.` |
| No compatible version | CONFLICT / NO_COMPATIBLE_VERSION | 5 | `Nenhuma versão de <pkg> é compatível com esta CLI.` (lists versions/ranges) |
| Another writer running | CONFLICT / OPERATION_IN_PROGRESS | 5 | `Outra operação está em andamento (PID <pid>).` (`Aguarde ou remova <lock> se o processo não existir.`) |
| Registry unreachable | NETWORK / REGISTRY_UNAVAILABLE | 6 | `Não foi possível acessar o registry.` (`Verifique sua conexão, VPN e ~/.npmrc.`) |
| Other npm failure | INTERNAL / NPM_FAILED | 1 | `O npm falhou ao <operação>.` (last npm lines) |
| Manifest invalid | VALIDATION / INVALID_MANIFEST, UNSUPPORTED_API_VERSION, ... | 2 | SDK messages |
| Inspection timeout | INTERNAL / INSPECTION_TIMEOUT | 1 | `O manifesto de <pkg> não respondeu a tempo.` |
| Consent missing (headless) | AUTH / CONSENT_REQUIRED | 3 | `<pkg> é um addon da comunidade e pede: <permissões>.` (`Repita com --trust e --grant-env.`) |
| Install scripts failed after commit | INTERNAL / INSTALL_SCRIPTS_FAILED | 1 | `Os scripts de instalação de <pkgs> falharam.` (`Use modular-cli addon rollback.`) |
| Package not installed | NOT_FOUND / ADDON_NOT_INSTALLED | 4 | `O addon <pkg> não está instalado.` |
| No previous generation | NOT_FOUND / NO_ROLLBACK_AVAILABLE | 4 | `Não há versão anterior para restaurar.` |
| Disable a module | CONFLICT / MODULE_CANNOT_BE_DISABLED | 5 | `Módulos da CLI não podem ser desabilitados.` |
| Grant not declared / above ceiling / official | VALIDATION / PERMISSION_NOT_GRANTABLE | 2 | `A permissão <x> não pode ser concedida a <pkg>.` |
| Unknown or policy key in config | NOT_FOUND or VALIDATION / UNKNOWN_SETTING | 4 / 2 | `Configuração desconhecida: <key>.` (lists keys; policy keys: `Definida pela política da CLI.`) |
| Invalid setting value | VALIDATION / INVALID_SETTING_VALUE | 2 | `Valor inválido para <key>: <issue>.` |
| config.yaml unparseable on set | VALIDATION / CONFIG_FILE_INVALID | 2 | `config.yaml inválido na linha <n>.` |
| Reset without `--yes` headless | VALIDATION / CONFIRMATION_REQUIRED | 2 | `Confirme com --yes.` |
| Scaffold target not empty | CONFLICT / TARGET_NOT_EMPTY | 5 | `O diretório <dir> não está vazio.` |
| Ctrl+C before commit | CANCELLED / OPERATION_CANCELLED | 130 | SDK message |

All failures before commit leave the active generation, `state/` and the cache unchanged; with `--json` the envelope carries `source: "addon-manager"` or `"config-manager"`.

## Lazy-loading impact

- No change to stage 1: modules' manifest data is still generated at build time; their handlers and the engine's install/config adapters load only when an `addon` or `config` command runs.
- `yaml` document API, `npm-client`, inspector and lock adapters are imported dynamically by the write flows, so read-only commands do not load them.
- The consent and wizard views load only in TUI mode.

## Test strategy

- **Unit:** spec parsing, version picking (ranges, dist-tags, prerelease), consent decision table, journal resolution, lock staleness rules, generation planning, YAML edits preserving comments, setting validation, scaffold file plan.
- **Property (fast-check):** granted ⊆ declared ∩ community ceiling and never `auth` for community; version pick is the max of the compatible set; YAML edit changes only the target path (parse(before) and parse(after) differ only there); journal resolution is idempotent.
- **Integration (temp CLI home + Verdaccio):** install/update/uninstall/rollback of fixture packages; `postinstall` fixture never runs; allowlisted rebuild runs only for listed packages; kill npm mid-install (active generation unchanged); kill between pointer and state (journal completes on next run); two concurrent installs (one `OPERATION_IN_PROGRESS`); stale lock; registry down; manifest with side effects runs only in the child; secrets file mode 0600.
- **Acceptance (PT-BR Gherkin):** `instalar-addon.feature`, `atualizar-addon.feature`, `remover-e-restaurar.feature`, `consentimento.feature`, `scripts-de-instalacao.feature`, `operacoes-concorrentes.feature`, `administrar-addons.feature`, `configuracao.feature`, `criar-addon.feature`, tagged `@REQ-<AREA>-NN`, using `addon-skills`, `addon-devin` and fixture addons published to Verdaccio.
- **Generated project:** CI-style test generates an addon with `init addon`, installs it against Verdaccio, runs its typecheck, lint and tests, then runs it via `MODULAR_CLI_DEV_ADDONS`.

## Risks / Trade-offs

- [Each transaction reinstalls `node_modules` into a new generation] → npm cache makes it seconds; measured in integration tests; hard links between generations can be added later without changing behavior.
- [Deleting old generations while a long-running process still lazy-imports from them] → keep active and previous; a process older than two commits gets `ADDON_LOAD_FAILED` with a hint to rerun.
- [`npm view` output shape for ranges differs between npm versions] → pinned via task 2.2 contract test against the system npm and later the bundled npm.
- [User's npm config points scopes to unexpected registries] → trust uses the lockfile `resolved` host, so such packages are `community`; `addon list` shows the origin host.
- [Install scripts allowlist runs code of official packages after commit] → only official tier, only listed names; failure suggests rollback.
- [Locks on shared or network home directories across hosts] → treated as alive; documented manual removal.
- [Comment-preserving edits fail on exotic YAML (anchors, multi-doc)] → refuse with `CONFIG_FILE_INVALID` rather than rewrite.

## Migration Plan

First writers of these files; nothing to migrate. Development CLI homes created by `engine-host` with no `addons/current` are treated as "no addons" and get generation 1 on the first install.
