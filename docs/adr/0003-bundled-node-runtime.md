# 0003. Bundled Node.js runtime and npm

- Status: accepted
- Date: 2026-12-11

## Context

The CLI and its addons depend on a specific Node.js version (language features, module resolution hooks, `node:diagnostics_channel`, security patches). Relying on the user's Node.js installation means supporting whatever version each user happens to have, and installing addons with whatever npm version is on their `PATH`.

At the same time, the first installation should be as simple as `npm install -g` for users who already have Node.js.

## Decision

1. **Each CLI release pins one Node.js version.** The runtime is the official Node.js binary for the platform plus its bundled npm (`lib/node_modules/npm`), with nothing else from the distribution.
2. **The runtime is distributed through npm, one package per platform.** Packages `@modular-cli/runtime-<os>-<cpu>` for `linux-x64`, `linux-arm64`, `darwin-arm64`, `darwin-x64` and `win32-x64` are built from the official Node.js distribution, verified against `SHASUMS256.txt` and its GPG signature (the build fails closed on any mismatch), declare `os` and `cpu` in their `package.json` and are listed as `optionalDependencies` of `@modular-cli/cli`, so npm downloads only the package for the current platform.
3. **`@modular-cli/cli` installed by the user's npm is a launcher.** On first run it installs the runtime and the application into the CLI home (see ADR 0004) and re-executes itself with the bundled Node.js. After that, the shims in the CLI home no longer need the user's Node.js.
4. **Addons are always installed with the bundled npm**, never with the npm on the user's `PATH`. The npm path is injected into the engine, so development and tests can point to the system npm until the bundled runtime exists.
5. **Deferred:** a Node.js single executable application (SEA) and native installers per OS. SEA needs a spike on dynamic `import()` of addons from disk and on the shared package redirection from ADR 0002. Native installers are the fallback if the npm-based bootstrap proves insufficient; they reuse the same CLI home layout.

## Consequences

- Behavior is reproducible per release: the same Node.js and npm everywhere.
- Each release publishes one runtime package per supported platform, with a compressed size in the tens of megabytes each. The private registry must accept packages of that size.
- Node.js security patches require a CLI release (or a runtime-only update, see ADR 0004).
- Until CI runners exist for every platform, only `linux-x64` is exercised end to end; the other platforms are covered by structural package tests and generated-shim tests.
- Users who install with `--ignore-scripts` are supported, because setup happens on first run instead of in a `postinstall` script.

## Alternatives considered

- **Use the user's Node.js.** Rejected: no control over the runtime version.
- **A version manager such as fnm or nvm.** Rejected: it is a manager that downloads the same official binary; it adds a moving part without reducing size.
- **SEA from the start.** Deferred, see item 5.
