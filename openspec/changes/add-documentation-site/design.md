# Design

## Context

Root Task orchestrates independent pnpm projects. prek already installs pre-push checks scoped to each project. The CLI reads TTY state from its process and CI suppresses the TUI. Hello exposes both a headless handler and an Ink view. The current CLI and examples pin registry versions of SDK and TUI components.

## Goals / Non-Goals

Make static pages and demonstrations reproducible from a revision. Keep the public contracts and CLI boot path intact. Exclude deployment, a browser shell and recording snapshots in Git.

## Decisions

### Site and reference

Use a private `app/docs` pnpm project with Next.js App Router static export, generated route params, trailing slashes and configurable base path. Fumadocs Core/UI and MDX supply navigation and a build-time search index queried in the browser. Centralize Tailwind v4 Catppuccin tokens and local fonts. Start with pt-BR labels in a locale dictionary. Keep one current version and changelog.

Use Markdown by default and MDX for examples. Cover installation, configuration, auth, updates, rollback, troubleshooting, JSON/CI, trust and permissions. Walk through Hello from scaffolding to test publication, then link Skills and Devin. Include SDK and TUI components, error codes, environment variables, glossary, bootstrap, lazy loading, observability, OpenSpec and contribution guides. Import only reviewed ADRs, glossary entries and flow.mmd files. Check links and exclude private engineering notes.

Root orchestration supplies data files from built public manifests, command help metadata and TypeDoc JSON for public SDK exports. Never import sibling project source into docs, execute command loaders for reference, or add filesystem dependencies. Docs unit tests use local fixtures. Production builds require fresh inputs. Validate duplicate routes, missing assets and unsupported fields.

Load Mermaid and react-zoom-pan-pinch only for diagrams. Render strict SVG without executable links, with a text fallback and fit, reset, fullscreen, keyboard, touch and export controls. Load the standalone asciinema player on demand. Use Shiki ANSI for static streams and map ANSI colors to Catppuccin Latte/Mocha. Preserve explicit terminal colors and whitespace. A transcript remains available for accessibility.

### Capture and verification

Register one root prek pre-push check independent of project file filters. Resolve outgoing tips from Git ref updates before hook dispatch if prek does not expose them. Test multi-ref pushes, first pushes, deletion and non-HEAD tips. Deduplicate tips per invocation. Refuse unresolved revisions. Keep project hooks scoped per REQ-GATE-02. Run the same verifier via `task docs:verify` with an explicit revision or HEAD. Never stage output or rewrite history.

Use an isolated temporary source snapshot per revision, frozen installs and fresh builds of core and Hello. Resolve exact consumer lockfile versions via Verdaccio. SDK reference uses current API sources. Unpublished TUI component edits reach recordings once consumers adopt the new version. Do not publish packages or run dev:sync-api from a hook. Cache dependency downloads only. Local docs:build uses current working sources in isolated staging and always repeats capture. Ignore generated assets, including .ansi and .cast, and reject tracked recordings in docs.

Declare scenario ID, mode, allowed command/argv, terminal size, synthetic inputs, ordered expectations, exit and deadline in YAML. Reject arbitrary shell, environment and path overrides. Use argv spawning, allowlisted environment, temporary HOME, npm config, CLI home and a single built Hello development Addon. Disable telemetry. Strip CI for the PTY child. Never forward user tokens or record input events. Check raw and rendered output for unsafe controls and sensitive data before export.

For hello say Ana collect stdout and stderr independently and check the greeting and exit 0. For hello ask use a fixed UTF-8 PTY, wait for “Qual é o seu nome?”, send Ana and Enter, wait for the greeting, send q and await exit 0. Encode timed output as asciicast. Match visible terminal states after cursor processing, ignoring elapsed time and chunk boundaries. Validate actual playback and style with browser tests. No golden recording comparison.

## Flow-First FCIS design

### Pipeline

```mermaid
flowchart TD
    A["E: resolve revision and read scenarios"] --> B["P: decode and authorize"]
    B -->|invalid| F["F: redacted failure"]
    B -->|valid| C["E: prepare isolated builds and homes"]
    C --> D{"D: mode"}
    D -->|static| H["E: collect streams"]
    D -->|replay| T["E: drive PTY and record"]
    H --> V["P: validate events, privacy and exit"]
    T --> V
    V -->|invalid| F
    V -->|valid| M{"D: purpose"}
    M -->|verify| X["E: discard and report"]
    M -->|build| G["E: generate reference and export to staging"]
    G --> S["E: promote complete site"]
    C -->|failure| F
    G -->|failure| F
    F --> Z["E: reap children and clean up"]
    S --> Z
    X --> Z
```

All shell failures and interruptions enter the same cleanup path. Never promote a failed run. Use unique staging per invocation and serialize final replacement at the output destination. Retries start fresh.

### Data and types

In app/docs/src/domain, ScenarioId is unique, dimensions and deadlines positive, Mode is static or replay. Capture moves from planned to running to validated or rejected. Only validated data can become an exported asset.

### Core (pure)

- `plan(UnknownInput) -> Result<Scenario[], InvalidScenario>` validates authorization and references.
- `advance(State, TerminalEvent) -> Result<State, Mismatch>` tracks ordered visible states.
- `validate(Scenario, Observation) -> Result<SafeCapture, CaptureFailure>` checks exit, content and privacy.
- `reference(PublicMetadata) -> Result<Page[], InvalidSource>` maps public declarations to unique routes.

### Shell (effects)

In app/docs/src/application/documentation/flows/capture-examples, orchestrate typed results. Outbound adapters own process, PTY, filesystem and export effects. Bootstrap wires the task entry. Root Task supplies revision inputs. Next routes and React components are inbound presentation boundaries. Framework route placement in src/app is the only layout exception. No CLI boot, dependency direction or public contract changes.

### Failure contract

Docs tasks expose stderr and process exit only. No new CliError or --json contract applies. Preserve actual CLI errors and envelopes as observations.

| Failure | CliError | Exit | Human diagnostic | --json |
| --- | --- | --- | --- | --- |
| Invalid input or privacy rejection | N/A | 1 | Scenario ID and safe reason | N/A |
| Wrong screen, streams or exit | Observed code if safe | 1 | Unmet assertion and reproduction task | Unchanged if captured |
| Missing tools, registry, revision or build inputs | N/A | 1 | Failing prerequisite and remedy | N/A |
| Timeout, export or cleanup failure | N/A | 1 | Stage and scenario if available | N/A |
| SIGINT | N/A | 130 | Interrupted stage | N/A |

## Risks / Trade-offs

Fresh builds cost push time. Measure cold and warm verification before considering optimizations. Pin PTY tooling and verify supported developer environments. Offline installs without cached dependencies fail explicitly. Never substitute old assets. Keep the previous complete export on failure.

## Test strategy

Use Vitest for decoding, reference and state transitions, fast-check for chunk/timing invariance and rejected inputs, temporary homes and a real built CLI for integration. Serve the static export under a prefix in Playwright with external requests blocked. Map PT-BR Gherkin in app/docs/acceptance to @REQ-DOC-01 through @REQ-DOC-05 for browser journeys, @REQ-DEV-08/09/11 for isolation and builds and @REQ-GATE-17 for temporary Git remotes. Keep the core acceptance corpus unchanged.
