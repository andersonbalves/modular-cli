# development-workflow Specification

## Purpose

Defines how developers set up, build and run the modular-cli projects, operate the local private npm registry, and propagate packages between projects that behave as separate repositories.

## Requirements

### Requirement: REQ-DEV-01 Independent projects
Each project (`app/api`, `app/core`, `app/addons-examples`) SHALL install, build, check and test using only files inside its own directory, its own lockfile and the configured registries.

#### Scenario: Project works in isolation
- **WHEN** a project directory is copied alone to an empty location and its install, build and check commands are run with the local registry available
- **THEN** every command succeeds without reading files outside the copied directory

#### Scenario: Project-level commands from its own directory
- **WHEN** a developer runs the project's check command from inside that project's directory
- **THEN** only that project is installed, built and checked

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

### Requirement: REQ-DEV-03 Package naming
Every package SHALL be published under the `@modular-cli` scope with the names defined by the package boundary ADRs: `sdk`, `ui-core` and `tui-components` in the api project; `cli`, `engine`, `module-api` and one package per module in the core project.

#### Scenario: Package names match the boundaries
- **WHEN** the package manifests of the api and core projects are listed
- **THEN** their names are exactly `@modular-cli/sdk`, `@modular-cli/ui-core`, `@modular-cli/tui-components`, `@modular-cli/cli`, `@modular-cli/engine`, `@modular-cli/module-api`, `@modular-cli/addon-manager` and `@modular-cli/config-manager`

#### Scenario: Dependency order in development publishing
- **WHEN** the api project is published for development
- **THEN** `ui-core` is published before the packages that depend on it, and consumers resolve every package to the version just published

### Requirement: REQ-DEV-04 Local private registry
The repository SHALL provide a local npm registry, started and stopped with one command each, that serves `@modular-cli/*` packages only from local storage and proxies every other package to the public npm registry.

#### Scenario: Scoped packages never come from the public registry
- **WHEN** a project installs a `@modular-cli/*` package that was never published locally
- **THEN** installation fails with a not-found error
- **AND** the registry does not query the public npm registry for it

#### Scenario: Third-party packages are proxied
- **WHEN** a project installs a package outside the `@modular-cli` scope through the local registry
- **THEN** the package is resolved from the public npm registry

#### Scenario: Registry not running
- **WHEN** a developer runs a task that needs the local registry while it is stopped
- **THEN** the task fails before installing or publishing
- **AND** the message names the command that starts the registry

### Requirement: REQ-DEV-05 Development prerelease publishing
Publishing a project for development SHALL first pass that project's check, then publish each of its public packages with a new, unique prerelease version under the `dev` dist-tag of the local registry.

#### Scenario: Repeated publishing does not collide
- **WHEN** the api project is published for development twice without source changes
- **THEN** both publications succeed with distinct prerelease versions
- **AND** the `dev` dist-tag points to the most recent one

#### Scenario: Failing check prevents publishing
- **WHEN** the api project's check fails
- **THEN** nothing is published
- **AND** the `dev` dist-tag keeps its previous value

#### Scenario: Published versions are prereleases
- **WHEN** any development publication completes
- **THEN** the published versions are semver prereleases and never plain releases

### Requirement: REQ-DEV-06 Synchronizing consumers
The repository SHALL provide one command that publishes the api project for development and updates the consuming projects (`app/core`, `app/addons-examples`) to the versions just published, recording them in each consumer's lockfile.

#### Scenario: Consumers receive the new api packages
- **WHEN** a developer runs the synchronization command after changing `@modular-cli/sdk`
- **THEN** `app/core` and `app/addons-examples` resolve `@modular-cli/sdk` to the version just published
- **AND** their lockfiles record that version

#### Scenario: Synchronization stops on publish failure
- **WHEN** publishing the api project fails
- **THEN** the consuming projects are not modified

### Requirement: REQ-DEV-07 One-command setup
The repository SHALL provide one setup command that verifies the required tools, installs the dependencies of every project and installs the Git hooks.

#### Scenario: Fresh clone setup
- **WHEN** a developer runs the setup command on a fresh clone with all required tools present and the local registry running
- **THEN** every project has its dependencies installed and the Git hooks are active

#### Scenario: Missing tool
- **WHEN** one of the required tools (Docker, Node.js, pnpm, Task, prek) is missing or below the required version
- **THEN** setup fails before changing anything
- **AND** the message names the missing tool and the required version

### Requirement: REQ-DEV-08 Development CLI home
Every repository task running the CLI SHALL use the repository's `.user/.modular-cli` except documentation captures, which MUST use fresh temporary homes per scenario. Neither mode SHALL use the developer's real `~/.modular-cli`.

#### Scenario: Development run uses the repository home
- **WHEN** a developer runs the CLI through a repository task outside documentation capture
- **THEN** the CLI process receives `MODULAR_CLI_HOME` pointing to `<repo>/.user/.modular-cli`

#### Scenario: Generated state is not committed
- **WHEN** a development run creates files under `.user/.modular-cli` other than the tracked sample configuration
- **THEN** those files are ignored by Git

#### Scenario: Isolated capture
- **WHEN** documentation runs a scenario
- **THEN** neither the developer's home nor the repository CLI home supplies configuration, credentials or installed Addons

### Requirement: REQ-DEV-09 Aggregate check
The repository SHALL provide one command that checks api, core, addons-examples and docs in that order, including scenario verification, and fails if any check fails.

#### Scenario: One project fails
- **WHEN** the aggregate check runs and the core project's check fails
- **THEN** the command exits with a non-zero code
- **AND** the output names the core project as failing

### Requirement: REQ-DEV-10 Scenario process lifetime
The acceptance harness SHALL settle each marker wait once and await termination of all children owned by the scenario before removing its directories. Diagnostics MUST be bounded and redact credentials.

#### Scenario: Marker seen
- **WHEN** a marker spans chunks or the wait starts after close with the marker already captured
- **THEN** the wait succeeds immediately upon detection even if the process subsequently fails

#### Scenario: Early termination
- **WHEN** spawn fails or the child closes without the marker before or during a wait
- **THEN** the wait fails promptly with sanitized executable, available exit status, signal and safe output excerpts

#### Scenario: Timeout or failed sibling
- **WHEN** a deadline expires or one of two concurrent launches fails
- **THEN** teardown stops every live sibling, awaits closure and safely tolerates repeated disposal without masking the original error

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

### Requirement: REQ-DEV-14 Documentation build inputs
The repository SHALL install the private docs project during setup and regenerate all terminal examples from versioned scenarios on every site build.

#### Scenario: Clean build
- **WHEN** the developer builds documentation after setup without previous captures
- **THEN** the static output includes freshly validated recordings, reference and local assets
- **AND** rebuilding after a CLI output change uses the new output or fails its expectations

#### Scenario: Invalid or unsafe capture
- **WHEN** a scenario requests an unauthorized command, emits private data or exceeds its deadline
- **THEN** the run fails with a bounded redacted diagnostic and publishes no partial output

#### Scenario: Concurrent runs and interruption
- **WHEN** two captures run concurrently and one is interrupted
- **THEN** the interrupted run terminates its children and cleans its temporary state without disturbing the other capture

### Requirement: REQ-DEV-15 Documentation GIF task
The repository SHALL provide a root task that regenerates the component demo GIFs from the built Showcase, and the tool check SHALL verify the GIF converter only for that task.

#### Scenario: Regenerate
- **WHEN** the developer runs the task with the converter installed
- **THEN** the GIFs under `docs/media/` are rewritten and the working tree shows only those files as changed

#### Scenario: Setup without the converter
- **WHEN** a developer runs setup without the converter
- **THEN** setup succeeds and reports the converter as optional

### Requirement: REQ-DEV-16 Contributor guide
The repository SHALL document how to contribute in a root `CONTRIBUTING.md` that requires an OpenSpec change for behavior changes, states branch, commit and pull request rules, and lists the attention points that reviews enforce, without restating AGENTS.md rules differently.

#### Scenario: Consistency with AGENTS.md
- **WHEN** `CONTRIBUTING.md` and `AGENTS.md` both describe the apply workflow
- **THEN** their rules agree and `CONTRIBUTING.md` links to `AGENTS.md` for agent-specific detail

#### Scenario: Entry points
- **WHEN** a contributor opens `README.md`
- **THEN** it links to `CONTRIBUTING.md`
