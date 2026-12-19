# ADR 0019 — Reproducible terminal capture

- **Status** — accepted
- **Date** — 2026-12-17

## Context

Handwritten terminal transcripts drift whenever the Host, an Ink view or a headless formatter changes. The site must show what the CLI actually prints, both headless output and interactive Ink sessions, without committing recordings that go stale and without trusting a developer's local state, credentials or CLI home (ADR 0004).

## Decision

- **Scenarios, not recordings, are versioned.** `app/docs/scenarios/*.yaml` declares the scenario ID, mode (`static` or `replay`), command and argv, terminal size, synthetic input, ordered expectations, exit code and deadline. The pure planner accepts only the rows of a fixed command table (Hello, the Showcase catalog with and without `--json`, an unknown-command error, the addon list, `showcase blocks --kind <kind>` for each block kind and `showcase errors --category <category>` with and without `--json` for each Showcase category; the last two groups are generated in code from two reviewed lists), each with its exact mode, input and exit status, and rejects arbitrary shell, environment and path overrides. The adapter, never the scenario, points the Host at the Hello and Showcase Addons. Generated `.ansi` and `.cast` files are ignored, and a tracked recording under `app/docs` fails every run.
- **Isolated capture.** Each run copies working sources (`capture`, `prepare`, `build`) or archives an explicit revision (`verify`) into a temporary workspace, builds api, core and Hello there with frozen installs, and runs each scenario with a temporary HOME, CLI home and npm configuration, an allowlisted environment, telemetry disabled and `CI` removed for the PTY child. Only the pnpm content-addressed store is shared. User tokens are never forwarded and input events are not recorded.
- **Validation by visible state.** Static scenarios collect stdout and stderr separately; replay scenarios drive a fixed UTF-8 PTY and serialize asciicast. Expectations match visible terminal states after cursor processing, in order, ignoring timing and chunk boundaries; raw and rendered output are checked for unsafe controls and sensitive data. There is no golden comparison.
- **Pre-push gate.** A root prek hook (REQ-GATE-20), installed behind `scripts/prek-wrapper.mjs` because prek exposes only the first ref update, resolves every outgoing tip, skips deletions, deduplicates and runs `verify --revision` per tip. The verifier refuses to run when its own code differs from the verified revision. `task docs:verify -- --revision <commit>` reproduces it by hand. Project hooks stay scoped (REQ-GATE-02).
- **One flow directory.** `app/docs/src/application/documentation/flows/capture-examples/` holds the entry, `flow.mmd` and a README with linked tests, as in ADR 0011; process, PTY and filesystem effects stay in outbound adapters.
- **Atomic outputs.** Every invocation stages its own output and promotes only a complete result; failures and SIGINT (exit 130) share one cleanup path and keep the previous output.

## Consequences

- A stale example blocks the push that introduced it, naming the scenario and the reproduction command.
- A push costs a fresh build per distinct tip: about 11 s with an empty pnpm store and 9 s warm, measured locally on linux-x64 with the Verdaccio registry up.
- Unpublished TUI component changes reach recordings only after consumers adopt the new version, because capture resolves the consumers' locked versions.
- Adding a scenario for another command means adding a row to the planner's command table in code review.

## Alternatives considered

- **Committed golden recordings** — drift silently and turn every timing change into a diff.
- **Capturing in the developer's checkout and CLI home** — hides failures behind uncommitted changes and risks recording credentials or installed Addons.
- **Running the gate only in CI** — the repository has no CI publishing the site yet, and a local gate catches the drift before the push.
