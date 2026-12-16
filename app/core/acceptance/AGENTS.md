# acceptance (agent guide)

Standalone Cucumber project: features in PT-BR under `features/` (tagged `@REQ-<AREA>-NN`), TypeScript steps under `steps/`, configuration in `cucumber.mjs`. It runs the built `modular-cli` binary as a child process and never imports product code.

## How it works (design D10)

- `BeforeAll` publishes each `fixtures/addons/*` package to Verdaccio as `@modular-cli/fixture-<name>` and installs them with the system npm into a template CLI home; each scenario that asks for the fixtures gets a copy.
- `support/modular-cli-test.mjs` is the test-only entry: it runs the same CLI (`runProcess`) with a fixture policy (catalog with the fixture packages, `localhost:58873` trusted). The shipped `bin.ts` always uses the embedded policy.
- `throws` is intentionally outside the catalog (a community addon); `future` has `apiVersion: 2`; `reactown` bundles its own `react`.

```sh
task registry:up                                                  # Verdaccio must be running
cd app/core && pnpm run build && pnpm --filter modular-cli-acceptance run test
```
