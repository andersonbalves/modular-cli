# cli-installation Specification

## Purpose

Defines how a CLI installed with the user's npm sets up its own home on first run, how later runs reach the active version, how it joins the user's PATH, and how it is removed.

## Requirements

### Requirement: REQ-INSTL-01 First-run bootstrap
When the CLI home has no active version, the launcher SHALL, under the `self-update` lock, copy its runtime to `runtime/<node-ver>/`, its application to `versions/<cli-ver>/`, generate the shims in `bin/`, and only then write `versions/current`; then it SHALL run the requested command with the bundled runtime.

#### Scenario: First run
- **WHEN** a user runs `modular-cli --version` right after `npm i -g @modular-cli/cli`
- **THEN** the CLI home contains the runtime, the version and the shims, `versions/current` names that version, and the version is printed

#### Scenario: Interrupted bootstrap
- **WHEN** the bootstrap is killed before writing `versions/current`
- **THEN** the next run restarts the bootstrap and leftover partial directories are removed

#### Scenario: Installed with ignore-scripts
- **WHEN** the user installed the package with `--ignore-scripts`
- **THEN** the first run bootstraps the same way

### Requirement: REQ-INSTL-02 Delegation to the active version
When an active version exists, the launcher SHALL execute it with its declared runtime, forwarding arguments, standard streams, environment and exit code, even when the launcher's own version differs.

#### Scenario: Launcher older than active version
- **WHEN** the global launcher is 0.1.0 and `versions/current` names 0.2.0
- **THEN** `modular-cli --version` prints 0.2.0

#### Scenario: Exit code forwarded
- **WHEN** the active version exits with 4
- **THEN** the launcher process exits with 4

### Requirement: REQ-INSTL-03 Shims
`bin/` SHALL contain a POSIX `sh` shim and a Windows `.cmd` shim that read `versions/current`, find the runtime declared by that version, and execute it with the version's entry point, forwarding arguments and exit code, without requiring any system Node.js.

#### Scenario: No system Node
- **WHEN** the shim runs with a `PATH` that contains no `node`
- **THEN** the command runs with the bundled runtime

#### Scenario: Generated Windows shim
- **WHEN** the `.cmd` shim is generated for a CLI home path containing spaces
- **THEN** every path in it is quoted and arguments are forwarded with `%*`

### Requirement: REQ-INSTL-04 PATH integration with consent
On first run in a TTY, when `bin/` is not on the `PATH`, the CLI SHALL ask for consent and, if accepted, add a marked block to the detected shell profile (bash, zsh, fish) or the Windows user `PATH`. Without a TTY or without consent, it SHALL print the exact instructions for each shell to stderr.

#### Scenario: Consent accepted on bash
- **WHEN** the user accepts on bash
- **THEN** `~/.bashrc` gains one block between `# >>> modular-cli >>>` and `# <<< modular-cli <<<` exporting `PATH`, and the rest of the file is unchanged

#### Scenario: Already configured
- **WHEN** the marked block already exists
- **THEN** the CLI does not ask again and does not duplicate it

#### Scenario: CI
- **WHEN** the first run happens without a TTY
- **THEN** no profile is changed and stderr shows the instructions

### Requirement: REQ-INSTL-05 Uninstall
`self uninstall` SHALL ask for confirmation (or require `--yes` headless), remove the marked `PATH` block, `bin/`, `runtime/` and `versions/`, and keep `config.yaml`, `state/` and `addons/` unless `--purge` is given.

#### Scenario: Keep user data
- **WHEN** the user runs `self uninstall --yes`
- **THEN** the profile block is removed, `config.yaml`, `state/` and `addons/` remain

#### Scenario: Purge
- **WHEN** the user runs `self uninstall --yes --purge`
- **THEN** the whole CLI home is removed
