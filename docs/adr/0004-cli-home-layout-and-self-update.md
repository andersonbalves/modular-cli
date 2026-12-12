# 0004. CLI home layout and atomic self-update

- Status: accepted
- Date: 2026-12-11

## Context

With a bundled runtime (ADR 0003), the CLI owns its installation: runtime, application versions, installed addons and user configuration. Updates must not break a working installation if interrupted, must not disturb other CLI processes running at the same time, and must never touch installed addons or user configuration.

## Decision

1. **The CLI home is `~/.modular-cli`**, overridable with the `MODULAR_CLI_HOME` environment variable. Development and tests point it to a local directory (`./.user/.modular-cli` in this repository, or a temporary directory in tests).
2. **Layout:**

   ```text
   ~/.modular-cli/
     bin/                   native shims (POSIX sh and Windows .cmd) added to the user's PATH
     runtime/<node-ver>/    bundled Node.js + npm (ADR 0003)
     versions/<cli-ver>/    installed application (cli, engine, modules)
     versions/current       pointer file holding the active CLI version
     config.yaml            owner: user. Preferences and per-addon sections only; the CLI never rewrites it
                            except through targeted `config set` edits that preserve comments
     state/addons.json      owner: CLI. Per installed package: enabled, origin, source, installedAt, user grants
     state/secrets.json     owner: CLI. Secret addon settings, owner-only permissions (0600)
     addons/current         owner: CLI. Pointer file naming the active addon home generation
     addons/generations/<n>/ owner: npm. Addon home generation (package.json + lockfile = what is installed);
                            current and previous kept (core ADR 0002)
     addons/manifest-cache.json  derived, rebuildable (ADR 0002)
     auth/                  owner: CLI. Tokens (ADR 0008)
     locks/                 one lock per resource (addons, state, self-update)
     outbox/                pending telemetry (ADR 0005)
   ```

3. **Shims resolve the active version** by reading `versions/current` and executing the application with the runtime that version declares. A pointer file is used instead of a symlink because symlinks need elevated privileges on Windows.
4. **`self update` is atomic.** It installs the new version with the bundled npm into a new `versions/<cli-ver>/` directory (and a new `runtime/<node-ver>/` if required), verifies it, then replaces `versions/current` with write-to-temp-and-rename. Interruption before the rename leaves the previous version active.
5. **Concurrent processes are safe.** A lock file serializes updates; running processes keep using the version directory they started with. The previous version is kept for rollback, and older versions are removed only when not in use.
6. **Ownership rules.** Trust tier is never stored: it is computed on every run from the policy (ADR 0009). Nothing in `config.yaml` can raise privileges. At boot the lockfile and `state/addons.json` are reconciled: a package without state is enabled without grants; state without a package is ignored with a warning. Writers replace files atomically (write to a temporary file in the same directory, then rename; stale temporary files are removed on a later run) and readers never lock. Taking the per-resource lock before writing arrives with the first command that writes shared state (`addon-lifecycle`, `self update`); the host only writes `addons/manifest-cache.json`, a derived file whose concurrent rebuilds are safe because every writer produces the same complete content.
7. **Updates never touch `addons/`, `state/` or `config.yaml`.** After an update, the host checks installed addons against the new SDK `apiVersion` and reports incompatible ones instead of failing the boot.

## Consequences

- Rollback is a pointer change.
- On the first run in a TTY, the CLI asks for consent and adds `~/.modular-cli/bin` to the `PATH` (as rustup and deno do): a marked block in the shell profile (bash, zsh, fish) or the Windows user `PATH`; `self uninstall` removes it. Without a TTY or consent it prints instructions, and the global launcher from npm keeps working at the cost of one extra Node.js process start per execution.
- Disk usage grows by one application version and possibly one runtime per retained version.

## Alternatives considered

- **Update in place.** Rejected: an interrupted update leaves a broken installation.
- **Delegate updates to `npm update -g`.** Rejected: depends on the user's npm and loses atomicity.
