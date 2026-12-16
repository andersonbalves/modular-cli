---
name: verify
description: Build and drive the modular-cli binary to observe a change in app/core at runtime (CLI and TUI).
---

# Verify app/core

Services: `task registry:up` (and `task auth:up` for login), from the repository root.

```sh
pnpm --dir app/core run build
export MODULAR_CLI_HOME=$(mktemp -d) NPM_CONFIG_USERCONFIG=$PWD/.user/.npmrc
node scripts/prepare-dev-home.mjs "$MODULAR_CLI_HOME"
node app/core/packages/cli/dev/bin-dev.mjs addon list
```

- The dev policy catalogs `@modular-cli/addon-skills` and `addon-devin`. Only `-dev` versions are published, so pass the exact version (`npm view <pkg> versions`).
- Consent flow: copy `acceptance/fixtures/addons/envy`, add `peerDependencies["@modular-cli/sdk"]: "^0.1.0"` (without it the tarball is refused), `npm pack`, then `addon install <tgz>`.
- TUI: run the same command inside `tmux -L <socket>` and use `send-keys` / `capture-pane`.
- For a refactor, `git archive origin/main app/core scripts` into a temp dir, build it and diff the outputs of the same script.
