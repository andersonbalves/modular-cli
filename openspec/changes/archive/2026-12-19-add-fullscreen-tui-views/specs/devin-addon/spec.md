## MODIFIED Requirements

### Requirement: REQ-DEVIN-02 Chat command
The addon SHALL provide one view-only command `devin [prompt...]` with options `--continue`, `--resume [session]` and `--model <model>`, whose view runs full screen (REQ-ADDON-10). A given prompt SHALL be submitted as the first turn. `--resume` without a value SHALL open the session picker. `--continue` and `--resume` together SHALL fail validation.

#### Scenario: Outside a terminal
- **WHEN** `devin` runs with `CI=true`
- **THEN** it fails with `VALIDATION/TUI_REQUIRED` and exit code 2, and no process starts

#### Scenario: Initial prompt
- **WHEN** the user runs `devin -- explique este repositório`
- **THEN** the chat opens and the first turn is that prompt

#### Scenario: Conflicting options
- **WHEN** the user runs `devin --continue --resume s1`
- **THEN** it fails with `VALIDATION/INVALID_ARGUMENT` naming both options, and no process starts

#### Scenario: Full screen
- **WHEN** the user runs `devin` in an interactive terminal and leaves with `/exit`
- **THEN** the chat used the whole screen with the prompt at the bottom, and the terminal shows its previous content again
