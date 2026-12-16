# Runtime build (agent guide)

Build tooling, not a published package: `build-runtimes.mjs` produces the `@modular-cli/runtime-<os>-<cpu>` packages.

- Never weaken verification: archives must match `SHASUMS256.txt` and its GPG signature with the vendored keys; any mismatch fails the build.
- The Node.js version must equal the one `@modular-cli/cli` declares (`version-drift.test.mjs`).
- Run `node --test test/` (the structural tests need the built packages under `dist/`); `task release:dev` publishes them to Verdaccio.
