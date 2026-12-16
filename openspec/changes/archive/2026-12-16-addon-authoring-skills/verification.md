# Verification

## 3.1 Fresh agent session (design D3), 2026-12-16

**Prompt** (no other context than the repository and its skills):

> Create an addon `hello` with a headless command and a TUI command, in app/addons-examples. It must pass the project's gates and run through the CLI with MODULAR_CLI_DEV_ADDONS.

plus a request not to commit or publish and to report skills used, gate output, CLI runs and gaps in the guidance.

**Result:** passed on the first attempt. The session loaded `modular-cli-addon`, `flow-first-fcis` and `flow-first-fcis-typescript` and created `app/addons-examples/packages/hello` (`hello say [name]`, `hello ask [name]`).

**Gate**, `task check` in `app/addons-examples` (re-run independently): format, lint, typecheck, boundaries (24 modules) and check-project-refs ok; 14 test files, 97 tests passed; coverage 100% lines, 96.77% statements, 88.33% branches.

**Runs** with `MODULAR_CLI_DEV_ADDONS=app/addons-examples/packages/hello`:

| Command | Outcome | Exit |
|---|---|---|
| `--help`, `hello --help` | lists the addon and both commands | 0 |
| `hello say`, `hello say Ana --json` | greeting; success envelope | 0 |
| `hello say " "` (human and `--json`) | `VALIDATION/INVALID_NAME` | 2 |
| `hello ask Ana` (human and `--json`) | greeting; re-run independently | 0 |
| `hello ask`, `--json`, `--no-tui` without a terminal | `VALIDATION/NAME_REQUIRED` | 2 |
| `hello ask` in a pseudo-terminal: type name, enter, `q` | greeting on screen | 0 |
| same: enter on empty field, esc | error on screen | 2 |
| same: ctrl+c | cancelled | 130 |

**Skill gaps found and fixed:** typing of command lookups in tests; shortcuts firing while `TextInput` is focused; `TextInput` props; retry on form errors; `--simulate-tui` behavior; build log on stdout under `task`; layout, failure mapping and requirement IDs where addons differ from the generic skills; new-package steps; the ctrl+c handling in the `skills` example.

## 3.2 FCIS review of `packages/hello`

No blocker or major finding.

| Slice | Purity | Flow | Failures | Security | Structure | Evidence |
|---|---|---|---|---|---|---|
| hello/say | ok | 1 minor | ok | 1 minor | ok | ok |
| hello/ask | ok | 1 minor | ok | 1 minor | ok | ok |

- **[Minor] Flow drawn in the README only.** `README.md` holds the Mermaid flow; there is no `flow.mmd`. Accepted: no effects are orchestrated.
- **[Minor] Control characters echoed.** `src/domain/greeting.ts` limits length but keeps control and escape characters, which are printed back. Low risk: the input is the user's own argument.
- **Gates:** as in 3.1. No lint, type or coverage configuration was changed.
