# acceptance (agent guide)

Standalone Cucumber project: features in PT-BR under `features/`, TypeScript steps under `steps/`, configuration in `cucumber.mjs`. It runs the built `modular-cli` binary; it never imports product code.

```sh
cd app/core && pnpm --filter modular-cli-acceptance run test
```
