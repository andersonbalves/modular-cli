# Glossary

Canonical vocabulary for code, specs, ADRs and documentation. Use these terms exactly; the "Avoid" column lists aliases that must not be used.

## Structure

| Term | Definition | Avoid |
| :--- | :--- | :--- |
| **CLI** | The `modular-cli` command-line tool as a whole: host, modules and installed addons. | generic CLI |
| **Host** | The running CLI process that discovers, loads and executes modules and addons. Implemented by `cli` (entry and wiring) and `engine` (behavior). | platform (as a noun for the process) |
| **SDK** | `@modular-cli/sdk`: the public contract addons depend on (manifest, context, ports, `CliError`, `Result` helpers, testing helpers). | api package, domain package |
| **TUI components** | `@modular-cli/tui-components`: the terminal design system (Ink components, keymap, theme tokens). | components package |
| **Engine** | `@modular-cli/engine`: the internal implementation of the platform. Never imported by addons or modules. | core (as a package name) |
| **Module API** | `@modular-cli/module-api`: the privileged contract modules depend on. Extends the addon context with administration ports. | platform-api |
| **Module** | A built-in, privileged addon shipped with the CLI (e.g. `addon-manager`, `config-manager`). Depends on the module API, never on the engine. | platform module, native addon |
| **Addon** | A package installed from npm that adds commands to the CLI through the SDK. | plugin, extension |
| **Composition root** | Code that chooses concrete adapters and wires them: `cli/src/bootstrap/wire.ts` and the engine's `src/bootstrap/`. Application code never selects an adapter (ADR 0011). | service locator, container |
| **Deferred provider** | A capability handed to the engine by a composition root that loads its concrete adapter only on first use (`AdapterProviders`). | lazy service, factory (for the injected value) |
| **Flow directory** | `application/<domain>/flows/<flow>/` holding a migrated flow's `<name>.flow.ts`, `<name>.flow.mmd` and `README.md` with linked tests (ADR 0011). | use-case folder, slice (for migrated flows) |

## Addons

| Term | Definition | Avoid |
| :--- | :--- | :--- |
| **Manifest** | Static, side-effect-free description of an addon or module: id, `apiVersion`, commands, requested permissions, and lazy references to handlers and views. Read at boot. | descriptor |
| **apiVersion** | Version of the addon contract a manifest targets. Used by the host to decide compatibility. | |
| **Command namespace** | The command prefix an addon owns; prevents addons from registering commands under another addon's or the host's names. | |
| **Policy** | The data the CLI release carries about what addons may do: modules, catalog, trusted registries, `allowAddonInstall`, `allowCommunityAddons` and the community ceiling. Validated at boot; nothing in the CLI home changes it (ADR 0009). | settings, config |
| **Policy source** | The `PolicySourcePort` the engine reads the policy through. Today an embedded adapter; a remote one later. | policy loader |
| **Permission ceiling** | The most an addon of a given tier can receive (`auth` and an `env` list, where `"*"` allows any valid name). Effective permissions never exceed it. | limit, quota |
| **Catalog** | The official list shipped with the CLI. It marks modules and built-in addons, lists official addons for discovery, and acts as the trust allowlist. | marketplace (for the data) |
| **Trust tier** | Computed trust level of an addon: `builtin` (shipped with the CLI), `official` (in the catalog and installed from a trusted registry) or `community` (anything else). Never declared by the addon. | trust level |
| **Origin** | Where an installed addon came from: `registry`, `tarball` (local `.tgz`) or `local` (development directory). | source |
| **Permission** | A capability an addon declares it needs in its manifest (e.g. `auth`, `env`, `spawn`). | scope |
| **Grant** | The user's decision to allow a permission for an addon, recorded in `state/addons.json` at install. For community addons the effective set is declared ∩ community ceiling ∩ grant. | |
| **Consent** | Explicit user approval before committing a community addon (interactive TUI confirmation or `--trust` with `--grant-env` and `--grant-spawn` in headless mode). | |
| **Prepared operation** | A staged install or update waiting for consent: a single-use handle, owned by the command that prepared it, that holds the `addons` lock and the staged generation until `commit` or `abort`. | pending install, transaction (in prose) |
| **Install scripts allowlist** | The `installScripts` list on an `official` catalog entry naming the exact packages allowed to run `npm rebuild` after commit. | |
| **Auth broker** | The host service that performs authenticated calls for addons; addons never see tokens. | |
| **Token store** | Where the auth broker keeps the user's tokens (a file in the CLI home with owner-only mode; the OS keychain later), behind `TokenStorePort`. Never reachable from an addon. | token cache |
| **Identity provider** | The OAuth2/OIDC service that authenticates the user and issues the tokens used by the auth broker. | IdP |
| **Audience** | An exact policy-approved host, including a non-default port, that may receive the user's access token. | |
| **Port** | An interface of the SDK (`ConfigPort`, `LoggerPort`, `TelemetryPort`, `AuthPort`, `ProcessPort`, and `UiPort` for headless handlers) through which the host gives an addon a service. An addon reaches effects only through ports. | service, API |
| **Process port** | `context.process`: the SDK port through which an addon starts a granted executable and talks to it over stdio (`spawn` → `ProcessHandle`). The engine resolves `PATH`, audits denials and kills leftovers when the command ends (ADR 0022). | exec, child process (in contracts) |
| **Agent client** | The ACP client (connection, session controller, transcript reducer, `AgentChatView`) in the example library `@modular-cli/acp-kit`, which agent wrappers may depend on; not part of the public API (ADR 0023, ADR 0024). | ACP SDK (that is the upstream library), agent-client package |
| **Scroll view** | `ScrollView` from `tui-components`: an area that shows the end of its content and scrolls with `pgup`/`pgdown`, keeping the reader's place when content grows (REQ-TUI-17/18). | viewport, transcript viewport |
| **Full-screen view** | A TUI view whose module sets `fullScreen: true`: the Host draws it on the terminal's alternate screen and restores the previous content when it ends; the view reads it with `useScreen()` (REQ-ADDON-10, REQ-TUI-16). | alt screen mode |
| **Agent wrapper** | An addon that starts a coding agent's ACP mode through the process port and shows the chat with the agent client, adding only an extension object for vendor features (for example the `devin` example addon). | agent addon, plugin |
| **Handler** | The object a command's `loadHeadless` resolves to: `execute(input, context)` returns a `Result` of output or `CliError`. | controller |
| **Error category** | One of the seven classes of failure (`INTERNAL`, `VALIDATION`, `AUTH`, `NOT_FOUND`, `CONFLICT`, `NETWORK`, `CANCELLED`) every `CliError` belongs to; each maps to exactly one exit code. | error type |
| **JSON envelope** | The single versioned document (`schemaVersion`, `ok`, `data` or `error`) a headless command writes to stdout with `--json`; published as a JSON Schema by the SDK. | JSON output |

## Installation and runtime

| Term | Definition | Avoid |
| :--- | :--- | :--- |
| **CLI home** | The CLI's own directory: `~/.modular-cli` by default, overridable with `MODULAR_CLI_HOME`. | config dir |
| **CLI state** | The files the CLI owns under `state/` (`addons.json`: enabled, origin, grants; `secrets.json`: secret addon settings). Distinct from `config.yaml`, which belongs to the user. | settings file |
| **Manifest cache** | `addons/manifest-cache.json`: the data part of each installed addon's manifest, keyed by package version, integrity, resolved URL and CLI version. Lets stage 1 build the command tree without importing addons. Derived and rebuildable. | command cache |
| **Addon home** | The npm project inside the CLI home (`addons/`) where addons are installed. | plugin home |
| **Generation** | One immutable directory `addons/generations/<n>/` holding `package.json`, `package-lock.json` and `node_modules/`. `addons/current` points to the active generation while the previous one is kept for rollback. | staging dir |
| **Runtime** | The bundled Node.js binary and npm pinned by a CLI release, distributed as one npm package per platform (`@modular-cli/runtime-<os>-<cpu>`) and installed in the CLI home as `runtime/<node-ver>/`. | embedded node |
| **Launcher** | The minimal `@modular-cli/cli` entry installed by the user's npm, which sets up the CLI home on first run and delegates to the active version with its runtime. | |
| **Shim** | Native script in `bin/` of the CLI home (`modular-cli` for POSIX, `modular-cli.cmd` for Windows) that starts the active version with its runtime. | |
| **Channel** | The npm dist-tag a self update follows: `latest` (default) or `dev`. `--version` pins an exact version instead. | branch, track |
| **Self-update** | Installation of a new CLI version into the CLI home, verified before the atomic switch of `versions/current`. Run with `self update`; reverted with `self rollback`. | upgrade |
| **Headless mode** | Non-interactive execution (`--json`, `--no-tui`, no TTY) for scripts and CI. | batch mode |
| **TUI mode** | Interactive execution rendered with Ink. | interactive UI |
| **Supervisor** | The process started by a leading `--watch`: it runs the command in a child, watches the development Addon directories and restarts the child on change. It writes status lines to stderr only (ADR 0017). | watcher, reloader |
| **Development link** | A `link:` override that points `app/core` or `app/addons-examples` at a local `app/api` package, created by `task dev:link`, recorded under `.user/` and never committed (ADR 0017). | symlink install |

## Presentation

| Term | Definition | Avoid |
| :--- | :--- | :--- |
| **Host frame** | The Host's reserved area around every TUI view: a one-row header (addon id and subcommand path) and a footer that takes no row while empty. Addons draw the body only; `useScreen()` reports its size. | chrome, shell |
| **Block** | One element of the closed presentation vocabulary (`status`, `text`, `table`, `tree`, `keyValue`, `section`, `list`, `code`) that a headless handler returns in `blocks`. Presentation only: never part of the JSON envelope. | widget, component (for headless output), element |
| **Presentation** | How the Host renders a headless result and its progress: blocks, theme, width, sanitization and the UI port. The Addon chooses what to show, the Host decides how. | formatting, output styling |
| **UI port** | `UiPort`, offered as `ctx.ui` to headless handlers only: `spinner` and `progress`, written to stderr by the Host, never failing a command. | progress API, logger |
| **UI core** | `@modular-cli/ui-core`: the pure, framework-free source of tokens, status symbols, `sanitize`, spinner frames and layout functions shared by `tui-components` and the Host. Addons never depend on it. | theme package, shared UI |

## Observability

| Term | Definition | Avoid |
| :--- | :--- | :--- |
| **Outbox** | Size-bounded JSONL queue in the CLI home (`outbox/`) where the host writes telemetry for later delivery. | |
| **Telemetry worker** | Detached process that reads the outbox and exports OTLP to the configured collector. | exporter thread |
| **Span** | A timed unit of work in a trace. Addons create child spans of the command span through `TelemetryPort.span`; they never touch the OpenTelemetry API. | trace segment |
| **Propagation targets** | Allowlist of hosts that receive W3C trace context headers from the CLI. | |
| **Audit event** | Security-relevant event recorded by the host (`security.*`, `addon.throw_violation`, `command.unhandled_crash`), never by an addon's `track`. It is persisted and exported even when the user disables usage telemetry, if the policy sets `auditAlwaysOn`, and is never dropped by sampling. | security log |
| **Sample rate** | Share of executions (`telemetry.sampleRate`, 0 to 1) whose trace is kept. Decided once per execution; the same decision sets the `traceparent` flags sent to propagation targets. | |

## Diagnostics and conformance

| Term | Definition | Avoid |
| :--- | :--- | :--- |
| **Host query** | `self doctor`, `self commands` or `self describe`: answered before the boot, without writing, importing installed code or using the network (ADR 0013). | read command |
| **Finding** | One line of the health report: check, status, stable code, message and next step. `unavailable` means there is no evidence, not that it is healthy. | error |
| **Command catalog** | Versioned, allowlisted description of the commands the host can tell without importing code; `partial` when some may be missing. | manifest dump |
| **Conformance report** | Result of `verifyAddon`: one status per check, where required evidence that is absent is `missing` and never passes. | validation result |

## Test evidence

| Term | Definition | Avoid |
| :--- | :--- | :--- |
| **Evidence** | What shows that a rule or requirement holds: a twin test, a reviewed grouped suite, a test or suite title, a Gherkin tag or a flow table row that links a test (ADR 0012). | coverage (for this meaning) |
| **Twin test** | `name.test.ts` next to `name.ts`. | unit test (for the naming rule) |
| **Enforced scope** | Paths or rules, listed in a reviewed config, where a new evidence finding fails the check. Everything else is report mode. | strict mode |
| **Evidence baseline** | Reviewed legacy findings that stay advisory inside an enforced scope. | ignore list |

## Acceptance and measurement

| Term | Definition | Avoid |
| :--- | :--- | :--- |
| **Acceptance executor** | A program that runs the PT-BR features against the built CLI: Cucumber (default) or the Rust runner (ADR 0010). | test framework |
| **Case** | One runnable scenario or outline example, identified by feature path, scenario line and example row line. | test |
| **Parity** | Both executors ran the same cases, once each, and every case passed with the same steps and process exits. | equivalence |
| **Pair** | One run of each executor under the same conditions (revision, binary, fixtures, services, worker count). | round |

## Experimental tools

Development-only, never published (ADR 0014).

| Term | Definition | Avoid |
| :--- | :--- | :--- |
| **Synthetic replay** | Running the installation flow from a hand-written fixture over memory ports and comparing effects and result. | recording, playback |
| **Replay fixture** | The versioned synthetic input of a replay: request, clock, IDs, ordered effects with their responses, and expected result. | trace dump |
| **Drift** | The first difference between the expected and the observed replay, reported as a position and a field path. | |
| **Grants file** | The MCP prototype's opt-in list of tool names, read on every request. It is not a Grant: no addon permission is involved. | token, ACL |

## Documentation

| Term | Definition | Avoid |
| :--- | :--- | :--- |
| **Documentation scenario** | A versioned YAML entry in `app/docs/scenarios/` declaring an allowlisted CLI command, terminal size, synthetic input, ordered expectations, exit code and deadline (ADR 0019). It is not an acceptance case. | example test, fixture |
| **Capture** | Running documentation scenarios against fresh isolated builds and validating their output; `static` collects headless streams, `replay` records an Ink session as asciicast. | snapshot, golden |
| **Recording** | The generated `.ansi` or `.cast` output of a validated capture. Always regenerated, never tracked in Git. | transcript (for the generated file) |
