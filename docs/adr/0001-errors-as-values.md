# 0001. Errors as values across the addon contract

- Status: accepted
- Date: 2026-12-11

## Context

Addons are written by teams outside the maintainer team and loaded at runtime. If the contract between an addon and the host relied on thrown exceptions, every addon bug or expected failure (invalid input, missing permission, network refusal) would surface as an untyped crash, with no stable code for scripts, CI pipelines or telemetry.

The CLI serves two audiences with the same command tree: humans in a TUI and automation in headless mode (`--json`, `--no-tui`). Both need the same failure semantics.

## Decision

1. **Expected failures are values.** Every function that crosses the addon contract (`@modular-cli/sdk`, `module-api`) and every flow in `engine` and `modules/*` returns `neverthrow` `Result` / `ResultAsync`, with failures modeled as discriminated unions. No `throw` for expected failures and no `domain/exceptions/`.
2. **`CliError` is the external failure shape.** It carries a stable, machine-readable `code` (e.g. `ADDON_NOT_FOUND`), a human message and optional hint/details. Codes are part of the public contract: renaming or removing one is a breaking change.
3. **Exit codes are a contract.** The SDK owns the exit code table. Each `CliError` code maps to exactly one exit code.
4. **Headless output uses one envelope.** With `--json`, stdout carries `{ "ok": true, "data": ... }` on success and `{ "ok": false, "error": { "code", "message", ... } }` on failure. Human-readable text goes to stdout/stderr only in non-JSON mode.
5. **One safety net for the unexpected.** Infrastructure failures and addon bugs (unexpected throws, rejected promises) propagate to a single boundary in the host: a top-level catch in the `cli` bootstrap for headless execution and an error boundary component for TUI rendering. The safety net maps them to a dedicated `CliError` code, a non-zero exit code and a redacted message, and records them in telemetry. A failed write is never reported as success.

## Consequences

- Scripts and CI can branch on `code` and exit code instead of parsing messages.
- Addon authors get compile-time exhaustiveness (`ts-pattern` `.exhaustive()`) over failure unions.
- The exact exit code table and initial `CliError` code catalog are specified by the `sdk-foundation` change; changing them later requires a contract change and an `apiVersion` assessment.
- Addons that throw still cannot crash the host silently, but they lose structured codes; the SDK testing helpers should make the `Result` path the easy path.

## Alternatives considered

- **Exceptions with error classes.** Rejected: types erase across package boundaries, `instanceof` breaks with duplicated package copies, and exhaustiveness is not checkable.
- **Plain `{ error?: string }` returns.** Rejected: no composition (`safeTry`), no typed failure unions.
