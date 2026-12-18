# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-DEV-02 No filesystem references across projects
A project's manifests and lockfile MUST NOT reference packages of another project through the filesystem (`link:`, `file:`, `workspace:` or relative paths leaving the project) in any committed content. While a development link is active (REQ-DEV-11) the working tree MAY contain them.

#### Scenario: Cross-project filesystem reference is rejected
- **WHEN** a manifest or lockfile in `app/core` references a package under `app/api` through a filesystem path or protocol and no development link is active
- **THEN** the project check fails
- **AND** the failure names the offending file and dependency

#### Scenario: Workspace references inside a project are allowed
- **WHEN** a package in `app/core` depends on another package of `app/core` through `workspace:`
- **THEN** the project check does not report it

#### Scenario: Active development link
- **WHEN** a development link is active and the project check runs locally
- **THEN** the references created by that link are reported as warnings and every other violation still fails

## ADDED Requirements

### Requirement: REQ-DEV-11 Development links
The repository SHALL provide tasks to link `app/core` and `app/addons-examples` to the local `app/api` packages (`sdk`, `ui-core`, `tui-components`), to unlink them and to show the state. Linking SHALL record the active links and the files it saved under the git-ignored `.user/`; unlinking SHALL remove only what linking added and restore the saved lockfile.

#### Scenario: Link
- **WHEN** the link task runs
- **THEN** `app/core` and `app/addons-examples` resolve `@modular-cli/tui-components` to `app/api/packages/tui-components` and the state task lists the links

#### Scenario: Unlink restores
- **WHEN** the unlink task runs after a link, without other changes to the manifests
- **THEN** the manifests and lockfiles are byte-equal to their state before the link

#### Scenario: Unlink after other edits
- **WHEN** the lockfile changed for another reason since linking
- **THEN** the unlink task refuses, names the file and leaves it untouched

### Requirement: REQ-DEV-12 One instance while linked
While links are active, the development entry SHALL make code of the linked packages use the Host's `react`, `ink` and shared packages, so there is one instance of each per process.

#### Scenario: Linked component renders
- **WHEN** a linked `tui-components` renders a view through the development CLI
- **THEN** its hooks work and only one `react` module instance is loaded

### Requirement: REQ-DEV-13 Watch task
The repository SHALL provide one task that starts the TypeScript watchers of the projects (the api packages only while linked) and the supervised development CLI, with `MODULAR_CLI_HOME` set as in REQ-DEV-08, and stops everything it started when it ends.

#### Scenario: Edit a component
- **WHEN** the task runs with links active, and `tui-components` source changes
- **THEN** the package is rebuilt and the supervised command restarts with the new component

#### Scenario: Stop
- **WHEN** the user ends the task
- **THEN** every watcher and the supervised child it started has stopped

#### Scenario: Without links
- **WHEN** the task runs with no active link and `app/api` source changes
- **THEN** the task does not rebuild `app/api` and its output says that changes there need the link task or `dev:sync-api`
