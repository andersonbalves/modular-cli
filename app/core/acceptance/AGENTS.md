# acceptance (agent guide)

Standalone Cucumber project: features in PT-BR under `features/` (tagged `@REQ-<AREA>-NN`), TypeScript steps under `steps/` grouped by business vocabulary (`command`, `output`, `cli-home`, `cache`, `addons`, `auth`, `install`, `telemetry`), configuration in `cucumber.mjs`. It runs the built `modular-cli` binary as a child process and never imports product code.

A second executor in `../acceptance-rs` (Rust, development only) runs the same features (ADR 0010). Every step you add or change here needs the same expression and assertions in `../acceptance-rs/src/steps/<group>.rs`; `task acceptance:parity` from `app/core` proves it.

## How it works (design D10)

- One run publishes and installs the fixtures once, whatever its worker count (`steps/support/shared.ts`). Scenarios that reset the Devin stub never overlap (`steps/support/serial.ts`); a new step that mutates shared service state belongs there.
- `BeforeAll` publishes each `fixtures/addons/*` package to Verdaccio as `@modular-cli/fixture-<name>` and installs them with the system npm into a template CLI home; each scenario that asks for the fixtures gets a copy.
- `support/modular-cli-test.mjs` is the test-only entry: it runs the same CLI (`runProcess`) with a fixture policy (catalog with the fixture packages, `localhost:48873` trusted). The shipped `bin.ts` always uses the embedded policy.
- `throws` is intentionally outside the catalog (a community addon); `future` has `apiVersion: 2`; `reactown` bundles its own `react`.

- Every process a scenario starts goes through `world.start` / `world.startCli`, never `spawn` or `execFile` directly. `After` calls `dispose`, which kills the live ones (`SIGKILL`), waits for every close and only then removes the CLI home and the install prefix. `stderrContains` fails on early exit, spawn error or deadline, with a bounded and redacted excerpt (no arguments, no environment). The harness is tested by `../test/acceptance-processes.gate.test.ts`, part of `pnpm run check`.
- The observability features (`telemetria-ponta-a-ponta`, `propagacao`, `opt-out-e-auditoria`, `sanitizacao`) need the collectors (`task otel:up`) and the Devin stub recreated with the current code. They find the execution's trace id in the `--debug-telemetry` output and poll `server/.data/otel/{traces,logs}.json` for it; the stub lists the `traceparent` it received at `GET /_requests` (reset with `DELETE`).

```sh
task registry:up                                                  # Verdaccio, mock IdP and Devin stub must be running
task otel:up                                                      # gateway and emulated Datadog collectors
cd app/core && pnpm run build && pnpm --filter modular-cli-acceptance run test   # serial
cd app/core && pnpm --filter modular-cli-acceptance run test --parallel 4       # 4 workers
```
