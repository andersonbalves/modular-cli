# Development loop

Specs: [addon-discovery](../../../../openspec/specs/addon-discovery/spec.md), [addon-installation](../../../../openspec/specs/addon-installation/spec.md), [development-workflow](../../../../openspec/specs/development-workflow/spec.md).

All commands run from the repository root. `task -x cli -- <args>` builds `app/core` and runs the CLI with its home in `.user/.modular-cli`; `-x` passes the CLI exit code through (without it, every failure exits 201).

## Run from the source directory (REQ-DISC-08)

```sh
task examples:build   # the CLI imports dist/, so rebuild after every change
export MODULAR_CLI_DEV_ADDONS=app/addons-examples/packages/<id>   # comma-separated
task -x cli -- --help
task -x cli -- <command> --json ; echo "exit $?"
task -x cli -- <command> --verbose          # addon logs on stderr
task -x cli -- <command> --simulate-tui     # TUI without the TTY check; needs a terminal to interact
```

`--simulate-tui` forces the TUI even when the arguments that would keep the command headless are given. To drive keys automatically, test the view with `ink-testing-library`.

`task` writes the build log to stdout, ahead of the envelope. To check `--json` output exactly, run the built CLI directly (after one `task -x cli -- --help`):

```sh
MODULAR_CLI_HOME="$PWD/.user/.modular-cli" node app/core/packages/cli/dev/bin-dev.mjs <command> --json
```

A directory that fails to load is skipped with `ADDON_SKIPPED (<code>)` on stderr.

Dev addons are `community` with no grants: `auth` is always denied and `getEnv` returns `undefined`. Cover those paths with the testing kit, or install the package.

## Install from the local registry (Verdaccio)

```sh
task registry:up
task examples:publish-dev   # runs the project check, then publishes every package as -dev
task -x cli -- addon install @modular-cli/addon-<id>@dev --registry http://localhost:48873 --trust
task -x cli -- addon list
task -x cli -- addon uninstall @modular-cli/addon-<id>
```

Unset `MODULAR_CLI_DEV_ADDONS` first. A package is `official` only when it is in the catalog of `app/core/packages/cli/dev/bin-dev.mjs` and comes from the local registry; any other needs `--trust`, plus `--grant-env A,B` for env variables.

For `auth` against the mock identity provider: `task auth:up`, then `task -x cli -- login`.
