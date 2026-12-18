# watch-mode Specification

## Purpose

Lets an Addon author or a CLI contributor run a command and have it rerun automatically when the code it loads changes, without hot reload and without changing what the command prints.

## Requirements

### Requirement: REQ-WATCH-01 Supervised run
`modular-cli --watch <command...>` SHALL run the command in a child process started from the same entry and with the same arguments minus `--watch`, passing the terminal through unchanged. The command's stdout, stderr and exit behavior SHALL be those of a normal run, and the supervisor SHALL write its own messages in PT-BR to stderr only.

#### Scenario: JSON output untouched
- **WHEN** `modular-cli --watch hello say --json` runs
- **THEN** each run's stdout is exactly one envelope and the supervisor's messages appear only on stderr

#### Scenario: No shell
- **WHEN** an argument contains shell metacharacters
- **THEN** the child receives it unchanged as one argument

### Requirement: REQ-WATCH-02 Watched files
The supervisor SHALL watch, recursively, the `package.json` and the directory of the entry point of every development Addon directory (`MODULAR_CLI_DEV_ADDONS`), plus any extra roots given by a development entry, ignoring `node_modules` and `.git`. It SHALL NOT watch installed Addons.

#### Scenario: Built file changes
- **WHEN** a file under the development Addon's `dist` changes
- **THEN** the supervisor schedules a restart

#### Scenario: Unrelated file changes
- **WHEN** a file outside the watched roots, or under `node_modules`, changes
- **THEN** nothing restarts

### Requirement: REQ-WATCH-03 Restart on change
After a change the supervisor SHALL wait until no further change arrives for 300 ms, stop the running child (graceful termination, then forced after 2 seconds), print one line naming the first changed path, and start the command again. Several changes inside the wait SHALL cause one restart.

#### Scenario: Burst of writes
- **WHEN** a build rewrites 30 files within 200 ms
- **THEN** the command restarts once

#### Scenario: Change while the command runs
- **WHEN** a watched file changes while the command is running
- **THEN** the running child is stopped and a new one starts after the wait

### Requirement: REQ-WATCH-04 Failure does not end the watch
When the command finishes, with any exit code, or fails to load, the supervisor SHALL print the exit code and `Aguardando alterações...` and keep watching. The next change SHALL start a new run.

#### Scenario: Broken build
- **WHEN** the Addon's build output is invalid and the run fails
- **THEN** the failure is shown as in a normal run (the `ADDON_SKIPPED` warning naming `ADDON_LOAD_FAILED`, then the command's own error, for example `INVALID_USAGE` for an unknown command) and the supervisor keeps watching, and fixing the build restarts the command

#### Scenario: Command completes
- **WHEN** a headless command finishes with exit code 0
- **THEN** the supervisor prints the exit code and waits for the next change

### Requirement: REQ-WATCH-05 Guards
`--watch` SHALL fail with `VALIDATION/WATCH_IN_CI`, exit 2, when `CI` is set, and with `VALIDATION/NOTHING_TO_WATCH`, exit 2, when there is no development Addon directory and no extra root. Neither case SHALL start a child.

#### Scenario: CI
- **WHEN** `CI=true modular-cli --watch hello say` runs
- **THEN** it fails with `WATCH_IN_CI`, no child starts and the exit code is 2

#### Scenario: Nothing to watch
- **WHEN** `modular-cli --watch hello say` runs without `MODULAR_CLI_DEV_ADDONS`
- **THEN** it fails with `NOTHING_TO_WATCH` and a hint naming the variable

### Requirement: REQ-WATCH-06 Signals
While a child is running, Ctrl+C SHALL cancel the command as in a normal run, and the supervisor SHALL then return to waiting. While the supervisor is waiting, Ctrl+C SHALL end it with exit code 0. A second Ctrl+C within one second SHALL end the supervisor immediately and stop any child.

#### Scenario: Cancel a run
- **WHEN** the user presses Ctrl+C while the command is running
- **THEN** the command is cancelled, the supervisor prints that it is waiting and keeps running

#### Scenario: Leave the watch
- **WHEN** the user presses Ctrl+C while the supervisor is waiting
- **THEN** the process exits with 0

### Requirement: REQ-WATCH-07 Terminal restoration
When a child that owns the terminal is stopped by a restart or by leaving the watch, the supervisor SHALL leave the terminal in a usable state: cursor visible and line mode restored. A restart SHALL NOT leave the previous TUI drawn over the next output.

#### Scenario: Restart a TUI
- **WHEN** a TUI view is running and a watched file changes
- **THEN** the view is stopped, the cursor is visible, the screen shows the restart line and the new run starts below it

### Requirement: REQ-WATCH-08 Fresh code on every run
Every run SHALL import the development Addons anew, bypassing the manifest cache, so a restart always sees the current files.

#### Scenario: Changed command summary
- **WHEN** the Addon's built manifest changes a command summary and the supervisor restarts
- **THEN** the new run's help shows the new summary

### Requirement: REQ-WATCH-09 Polling fallback
When the environment variable `MODULAR_CLI_WATCH_INTERVAL` holds a positive number of milliseconds, the supervisor SHALL detect changes by polling at that interval instead of file system events.

#### Scenario: Polling
- **WHEN** `MODULAR_CLI_WATCH_INTERVAL=500` is set and a watched file changes
- **THEN** the supervisor restarts the command within one second after the debounce
