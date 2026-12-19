## MODIFIED Requirements

### Requirement: REQ-SHOW-02 Commands
The showcase SHALL provide `showcase gallery` (view-only), `showcase demo <Component>`, `showcase catalog`, `showcase blocks`, `showcase progress`, `showcase spinner` and `showcase errors`. Each headless command SHALL also support `--json`.

#### Scenario: Gallery outside a terminal
- **WHEN** `showcase gallery` runs with `CI=true`
- **THEN** it fails with `VALIDATION/TUI_REQUIRED` and exit code 2

#### Scenario: Catalog in JSON
- **WHEN** `showcase catalog --json` runs
- **THEN** stdout is one envelope whose `data` lists every catalog entry with its kind and where to see it

## ADDED Requirements

### Requirement: REQ-SHOW-10 Single component demo
`showcase demo <Component>` SHALL render only the named catalog component's gallery demo, with keyboard focus and the full terminal width, and a key hint for leaving. `esc` or `q` SHALL exit with code 0, unless the focused demo is a text input, where only `esc` exits. The catalog SHALL show `showcase demo <Component>` as where to see each component.

#### Scenario: Known component
- **WHEN** `showcase demo SelectList` runs in a terminal
- **THEN** only the `SelectList` demo is shown, it reacts to `↓` and `Enter`, and `esc` exits with code 0

#### Scenario: Text input keeps `q`
- **WHEN** `showcase demo TextInput` runs and the user types `q`
- **THEN** `q` is typed into the field and the command keeps running

#### Scenario: Unknown component
- **WHEN** `showcase demo Nope` runs
- **THEN** it fails with category `VALIDATION`, exit code 2, and a message that lists the valid component names

#### Scenario: Outside a terminal
- **WHEN** `showcase demo SelectList` runs with `CI=true`
- **THEN** it fails with `VALIDATION/TUI_REQUIRED` and exit code 2
