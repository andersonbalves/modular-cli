# ADR 0022 — Process port and spawn permission

- **Status** — accepted
- **Date** — 2026-12-19

## Context

An addon that wraps a coding agent (for example `devin acp`) must start a long-lived child process and talk to it over stdio. Until now the SDK exposed no process access (REQ-PORT-01), and an addon importing `node:child_process` would escape the policy and the audit trail.

## Decision

- **`context.process.spawn(executable, args, { path?, cwd?, signal? })`** returns `ResultAsync<ProcessHandle, CliError>`. The handle has `stdout` (`AsyncIterable<Uint8Array>`), `stderrLines`, `write`, `end`, `exited` and `kill`. The SDK keeps ES2024 types, without Node or DOM types.
- **The engine owns the adapter.** It spawns without a shell, resolves `PATH` itself (honouring `PATHEXT` on Windows) and keeps a per-run registry. When the command ends, it sends `SIGTERM`, then `SIGKILL` after 2 s. The authorization check is a pure function: the name must be granted, an explicit `path` must have that file name, and the engine emits one `security.spawn_denied` audit event per executable per run.
- **`permissions.spawn` is a list of executable names**, consented like `env`. Ceilings may use `"*"` (community: `["*"]`, so the grant limits it). Grants live in `state/addons.json` as `grants.spawn` (absent means `[]`), with `--grant-spawn` on install and update, `--grant-spawn` and `--revoke-spawn` on `addon permissions`, and a toggle in the TUI consent screen.
- **Development directories** (`MODULAR_CLI_DEV_ADDONS`) get the declared names ∩ the community ceiling without a grant. Naming the directory is the developer's own consent.
- **Gate:** `addons-spawn-through-port` (`pnpm run boundaries`) rejects `node:child_process` in an addon's `src/`.

## Consequences

- An agent wrapper is a thin addon: manifest, a view, and `spawn: ["devin"]`.
- **A name is not a hash.** A malicious `devin` earlier on `PATH` would be started. This is the trust the user already gives `PATH`. `binaryPath` narrows it to one file with the granted name.
- Old state files decode unchanged.

## Alternatives considered

- **`node:child_process` inside the addon** — escapes the policy and the audit.
- **A boolean `spawn`** — a granted addon could start any binary, a shell included.
- **A generic `exec` that returns the whole output** — ACP needs a long-lived, two-way stream.
