# 0002. Staged addon install with generations, no install scripts and the user's npm configuration

- Status: accepted
- Date: 2026-12-11

## Context

Installing, updating and removing addons runs third-party code paths on the user's machine and rewrites the addon home while other CLI processes may be reading it. An approach that installs directly into the addon home and undoes the change on failure leaves windows where the addon home is half-changed, places code on disk before the user consents, and cannot roll an update back reliably. npm install scripts (`preinstall`, `install`, `postinstall`) of any package or transitive dependency would execute before the CLI validates the manifest or shows the requested permissions.

## Decision

1. **Generations with a pointer and reader leases.** The addon home is `addons/generations/<n>/`, selected by the pointer file `addons/current`. Every install, update and uninstall prepares a new generation (`<n>.tmp/`, copying `package.json` and lockfile, then running npm), inspects it, and commits by replacing `addons/current` atomically (temp + rename). Readers acquire a shared OS lease on the active generation and recheck the pointer; post-commit cleanup keeps the active and previous generations (with `state-before.json` for `addon rollback`) and removes older generations only after acquiring their exclusive OS lease. A commit journal in `locks/addons.journal` makes the pointer switch plus state, cache and secret-deletion writes idempotently recoverable after a crash without storing secret values; boot detects a pending journal read-only and fails closed for affected addons until a writer recovers it.
2. **Inspection in a child process.** The staged manifest is imported and validated by a separate Node.js process, never by the CLI process, before any consent or commit.
3. **Install scripts never run by default.** npm always runs with `--ignore-scripts`. A catalog entry in the policy (root ADR 0009) may list `installScripts`; for `official` addons only, the CLI runs `npm rebuild` for exactly those packages after commit.
4. **The user's npm configuration.** npm runs with the user's own configuration (registry, scopes, authentication), overridable per operation with `--registry`. Trust does not depend on it: it is computed from the lockfile `resolved` host and the policy.
5. **One writer at a time.** Process-held OS advisory locks (`addons`, `config`, `secrets`, acquired in that total order and released in reverse) on stable lock files that are never unlinked serialize writers. The OS releases ownership on crash; metadata (`.info`) is diagnostic only, and unsupported or remote filesystems fail closed.

## Consequences

- Other processes never see a half-changed addon home; a running process keeps using the generation it started with.
- Each operation reinstalls `node_modules` into a new directory (fast with the npm cache, but not free).
- Addons that need native builds work only when listed in the policy; authors must avoid install scripts.
- A misconfigured `~/.npmrc` can make a catalog package install as `community` (from an untrusted host), which is the safe failure.

## Alternatives considered

- **Install in place with rollback.** Rejected: inconsistent windows and unreliable rollback.
- **Rename `addons` and `addons.next` directories.** Rejected: two renames leave a moment without an addon home, and directory renames with open handles fail on Windows.
- **Allow install scripts for official addons.** Rejected: transitive dependencies would also run scripts; an explicit allowlist keeps it auditable.
- **A CLI-owned `.npmrc` derived from the policy.** Rejected for now: authentication to private registries would depend on the auth broker; may be revisited.
