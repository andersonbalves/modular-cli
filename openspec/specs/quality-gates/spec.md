# quality-gates Specification

## Purpose

Defines the automated checks that guard every commit and push in the modular-cli projects, so Flow-First FCIS rules, test coverage and commit conventions are enforced before code leaves a developer's machine.

## Requirements

### Requirement: REQ-GATE-01 Pre-commit checks
Before a commit is created, the hooks SHALL check formatting, linting and types for each project that has staged files, and MUST block the commit when any check fails.

#### Scenario: Lint violation blocks the commit
- **WHEN** a developer commits a staged file with a lint error in `app/api`
- **THEN** the commit is not created
- **AND** the output names the file and the rule violated

#### Scenario: Type error blocks the commit
- **WHEN** a staged change introduces a type error in `app/core`
- **THEN** the commit is not created
- **AND** the output shows the type error location

#### Scenario: Formatting is fixed or reported
- **WHEN** a staged file is not formatted according to the project's formatter
- **THEN** the commit is not created
- **AND** the file is reformatted in the working tree so the developer can stage it again

### Requirement: REQ-GATE-02 Checks are scoped to the affected projects
Each project SHALL own its hook configuration, and a hook run MUST execute a project's checks only when files of that project are involved.

#### Scenario: Unaffected project is skipped
- **WHEN** a commit stages files only under `app/api`
- **THEN** the checks of `app/core` and `app/addons-examples` do not run

#### Scenario: Project configuration travels with the project
- **WHEN** a project directory is moved to its own Git repository
- **THEN** its hook configuration works there without changes

### Requirement: REQ-GATE-03 Conventional commit messages
Commit messages SHALL follow the Conventional Commits format with a scope from the allowed list (`api`, `core`, `examples`, `server`, `openspec`, `docs`, `skills`), and the hooks MUST reject any other message.

#### Scenario: Valid message
- **WHEN** a developer commits with the message `feat(api): add manifest contract`
- **THEN** the message check passes

#### Scenario: Missing or unknown scope
- **WHEN** a developer commits with the message `feat: add manifest contract` or `feat(web): add manifest contract`
- **THEN** the commit is not created
- **AND** the output lists the allowed scopes

#### Scenario: Free-form message
- **WHEN** a developer commits with the message `updates`
- **THEN** the commit is not created
- **AND** the output explains the expected format

### Requirement: REQ-GATE-04 Pre-push tests with coverage thresholds
Before a push, the hooks SHALL run the unit and property tests of each affected project with coverage, and MUST block the push when a test fails or when line coverage is below 95% for `domain/` and `*.state.ts` files or below 90% for the project as a whole.

#### Scenario: Failing test blocks the push
- **WHEN** a developer pushes and a unit test of an affected project fails
- **THEN** the push is aborted
- **AND** the output names the failing test

#### Scenario: Domain coverage below threshold
- **WHEN** the tests pass but `domain/` line coverage of an affected project is 94%
- **THEN** the push is aborted
- **AND** the output shows the measured coverage and the 95% threshold

#### Scenario: Global coverage below threshold
- **WHEN** the tests pass, `domain/` coverage is at least 95% and global line coverage is 89%
- **THEN** the push is aborted
- **AND** the output shows the measured coverage and the 90% threshold

#### Scenario: Project without source yet
- **WHEN** an affected project has no source files to measure
- **THEN** the coverage check passes

### Requirement: REQ-GATE-05 Layer boundaries
The checks SHALL fail when code in a package violates the Flow-First FCIS layer rules: `domain/` imports only `domain/` and pure libraries; `application/` does not import `adapters/inbound/`, `tui/` or `bootstrap/`; `tui/` and `adapters/inbound/` do not import `adapters/outbound/` or `bootstrap/`; only `bootstrap/` wires everything.

#### Scenario: Domain imports an outbound adapter
- **WHEN** a file under `src/domain/` imports a module under `src/adapters/outbound/`
- **THEN** the check fails
- **AND** the output names the importing file, the imported module and the rule

#### Scenario: Allowed direction
- **WHEN** a file under `src/application/` imports a module under `src/domain/`
- **THEN** the check does not report it

### Requirement: REQ-GATE-06 Package boundaries
The checks SHALL fail when a package depends on a package outside its allowed set: addons only on `sdk`, `tui-components` and `agent-client`; modules only on `module-api`, `sdk` and `tui-components`; `engine` only on `sdk` and `module-api`; `module-api` only on `sdk`; `tui-components` only on `sdk` and `ui-core`; `agent-client` only on `sdk` and `tui-components`; `ui-core` on no `@modular-cli` package; `sdk` only on `ui-core`, and only its testing entry imports it. `cli` MAY also depend on `ui-core`; no other package SHALL.

#### Scenario: Module imports the engine
- **WHEN** a file in a module package imports `@modular-cli/engine`
- **THEN** the check fails
- **AND** the output names the module, the forbidden dependency and the allowed set

#### Scenario: Addon imports the module API
- **WHEN** an example addon declares or imports `@modular-cli/module-api`
- **THEN** the check fails

#### Scenario: Engine imports the shared pure package
- **WHEN** a file in `engine` imports `@modular-cli/ui-core`
- **THEN** the check fails naming the package, the dependency and the allowed set

#### Scenario: Shared package depends on the SDK
- **WHEN** `ui-core` declares or imports `@modular-cli/sdk`
- **THEN** the check fails

#### Scenario: SDK main entry stays free of the shared package
- **WHEN** the import graph of the SDK main entry is inspected
- **THEN** it reaches no `@modular-cli` package, and only the testing entry reaches `ui-core`

#### Scenario: Agent client imports UI core
- **WHEN** a file in `agent-client` imports `@modular-cli/ui-core`
- **THEN** the check fails naming `agent-client`, `ui-core` and the allowed set

### Requirement: REQ-GATE-07 Purity guards
The checks SHALL fail when files under `domain/` or named `*.state.ts` use effects: Node.js I/O modules, `process`, `console`, `Date.now()` or `new Date()` without arguments, `Math.random()`, `crypto.randomUUID()`, or imports of `react` or `ink`.

#### Scenario: Clock read in the domain
- **WHEN** a file under `src/domain/` calls `Date.now()`
- **THEN** the check fails
- **AND** the output names the file and the forbidden global

#### Scenario: Ink import in a state module
- **WHEN** a `*.state.ts` file imports `ink`
- **THEN** the check fails

### Requirement: REQ-GATE-08 Repository hygiene
Before a commit, the hooks SHALL reject files that contain private keys or unresolved merge conflict markers, invalid YAML or JSON, files above 500 KiB, and file names that conflict on case-insensitive or Windows file systems.

#### Scenario: Private key staged
- **WHEN** a developer stages a file containing a private key
- **THEN** the commit is not created
- **AND** the output names the file

#### Scenario: Invalid YAML staged
- **WHEN** a developer stages a YAML file that does not parse
- **THEN** the commit is not created

### Requirement: REQ-GATE-09 Same checks on demand
Every check run by the hooks SHALL also be available as a project command, and running it manually MUST produce the same result as the hook for the same files.

#### Scenario: Manual run matches the hook
- **WHEN** a developer runs the project's check command on a tree where the pre-commit hook would fail
- **THEN** the command fails with the same findings

### Requirement: REQ-GATE-10 Core test type coverage
Core typechecking SHALL cover package and nested module tests, TSX, helpers and acceptance steps in pre-commit and manual checks. Production builds MUST exclude test sources.

#### Scenario: Type error outside src
- **WHEN** a test fixture introduces a type error under package test or acceptance steps
- **THEN** both checks fail with file and location even when no production file imports it

#### Scenario: Clean distribution
- **WHEN** the corrected fixtures pass and the production build runs
- **THEN** test helpers and step definitions are absent from the shipped artifact

### Requirement: REQ-GATE-11 Lazy adapter composition
The engine boundary check SHALL restrict concrete outbound factory selection to composition roots and report the offending import chain. Type-only references and injected capabilities remain valid.

#### Scenario: Indirect factory selection
- **WHEN** application selects a concrete adapter by static import, dynamic import or re-export
- **THEN** the check fails with source, destination and rule

#### Scenario: Lazy provider
- **WHEN** bootstrap supplies a deferred adapter to an application flow
- **THEN** the boundary check passes and warm help and version never instantiate the provider

### Requirement: REQ-GATE-12 Installation flow navigation
The migrated installation pilot SHALL provide a discoverable entry, diagram, traceability table and linked tests under the existing layer boundaries. Checks SHALL restrict this layout rule to migrated flows.

#### Scenario: Missing evidence
- **WHEN** a pilot link points at a moved test or missing flow diagram
- **THEN** validation identifies the stale path and flow

#### Scenario: Unmigrated area
- **WHEN** a legacy flow outside the pilot retains its current structure
- **THEN** the pilot layout check leaves it untouched

### Requirement: REQ-GATE-13 Incremental test evidence
The inventory SHALL require a unit twin `<name>.test.ts(x)` beside every source file with behavior, accepting only justified exemptions. Enforcement SHALL begin only in reviewed scopes and apply to new behavior.

#### Scenario: New untested rule
- **WHEN** a new behavioral file in an enforced scope lacks a twin and an exemption
- **THEN** the check fails naming the missing twin

#### Scenario: Grouped suite is not a twin
- **WHEN** a file is exercised only by another file's test or by a typed suite such as `.int.test`
- **THEN** the file is reported as missing

#### Scenario: Existing exceptions
- **WHEN** a type-only barrel or a process entry point has a documented classification
- **THEN** the report shows the rationale without demanding a test

### Requirement: REQ-GATE-14 Requirement traceability
The report SHALL link active requirement IDs with tests, feature tags and flow tables, distinguish missing evidence from missing E2E tags and flag duplicates, orphan references and broken links.

#### Scenario: Grouped IDs
- **WHEN** a suite mentions REQ-DISC-03/04/05 and an archive repeats those requirements
- **THEN** each active ID receives its own evidence and archived duplicates are ignored

#### Scenario: Adoption
- **WHEN** a fixture includes an unknown tag, duplicate definition or stale link
- **THEN** the report locates each finding and only reviewed blocking rules fail on new regressions

### Requirement: REQ-GATE-15 Reproducible properties and models
Invariant failures SHALL expose a replayable seed, shrink path and minimized counterexample. The prepared-operation model SHALL compare actual outcomes and resource ownership after each generated action.

#### Scenario: Ownership fault
- **WHEN** a generated sequence crosses owners, repeats finalization or injects a setup failure
- **THEN** replay reproduces any mismatch in lock ownership, staging, committed state or handle validity

### Requirement: REQ-GATE-16 Mutation pilot
The domain mutation pilot SHALL report killed, surviving, uncovered and timed-out mutations, elapsed cost and reproducible scope separately from coverage.

#### Scenario: Survivor review
- **WHEN** a controlled rule mutation survives
- **THEN** the report identifies the rule and evidence gap without imposing a repository-wide threshold

#### Scenario: Tool failure
- **WHEN** the mutation process crashes
- **THEN** the run is marked incomplete with a failing tool status and no passing score

### Requirement: REQ-GATE-17 Distinct flow and handler filenames
Flow sources, flow diagrams and handler files SHALL carry a descriptive name (`<name>.flow.ts`, `<name>.flow.mmd`, `<module>.handlers.ts`). The boundary check MUST fail on a generic name or on two flow files with the same name in one project.

#### Scenario: Generic name
- **WHEN** a project contains `flow.ts`, `flow.mmd`, `flows.ts` or `handlers.ts` under its packages
- **THEN** the check fails naming the file and the expected form

#### Scenario: Duplicate name
- **WHEN** two directories of one project each contain `update.flow.ts`
- **THEN** the check fails naming both paths

#### Scenario: Descriptive names
- **WHEN** every flow and handler file has a distinct descriptive name
- **THEN** the check reports nothing for the naming rule

### Requirement: REQ-GATE-18 Test type in the filename
Test files SHALL declare their type by suffix: `.test` for the unit twin, `.int.test`, `.pbt.test`, `.contract.test` or `.gate.test` otherwise. The check MUST fail when a name or its content contradicts this.

#### Scenario: Retired suffix
- **WHEN** a file ends in `.integration.test.ts`, `.registry.test.ts` or `.spec.test.ts`
- **THEN** the check fails naming the accepted suffixes

#### Scenario: Plain test without a source
- **WHEN** a `.test` file under `packages/` has no source file of the same name beside it
- **THEN** the check fails asking for a type suffix or a rename

#### Scenario: Property outside a property file
- **WHEN** a test file anywhere in the project without the `.pbt.test` suffix loads `fast-check` or `@fast-check/*`, statically, by re-export or dynamically
- **THEN** the check fails naming the file

### Requirement: REQ-GATE-19 Development links are never committed
A cross-project filesystem reference (`link:`, `file:`, `portal:` or a path leaving the project) in a manifest, workspace file or lockfile SHALL block the commit when staged, SHALL block the push when present in a pushed commit, and SHALL fail the project check in CI. The local project check SHALL only warn while a development link is recorded as active.

#### Scenario: Staged link
- **WHEN** a developer stages a `pnpm-workspace.yaml` containing a `link:` override to `app/api`
- **THEN** the commit is not created and the output names the file and the dependency

#### Scenario: Link left in a commit
- **WHEN** a commit that contains a development link is pushed after the commit hook was skipped
- **THEN** the push is blocked naming the commit's file and dependency

#### Scenario: Local check with an active link
- **WHEN** a development link is active and the developer runs the project check
- **THEN** it passes with a warning that names the active links

#### Scenario: CI is strict
- **WHEN** the project check runs with `CI` set and a link is present
- **THEN** it fails even if an active-link record exists

### Requirement: REQ-GATE-20 Verify documentation scenarios before push
The repository SHALL run every versioned terminal scenario against fresh builds of each distinct outgoing commit tip before a push and expose the same check on demand. Only scenario definitions and their expectations SHALL be tracked as capture inputs. Generated recordings MUST stay out of Git.

#### Scenario: Successful verification
- **WHEN** a push updates a branch and every scenario meets its expected output, transitions and exit status
- **THEN** the gate passes without changing tracked files, staging or committing anything
- **AND** differences in wall-clock timing alone do not fail verification

#### Scenario: Stale example or failed capture
- **WHEN** a command fails unexpectedly, a required screen is absent, output is invalid or the capture tool is unavailable
- **THEN** the push is blocked with the failed scenario or prerequisite and a manual reproduction command
- **AND** a previous recording cannot satisfy the check

#### Scenario: Different local state
- **WHEN** uncommitted changes or a different checkout would hide a failure in the outgoing revision
- **THEN** verification uses the outgoing revision or blocks with an actionable diagnostic

#### Scenario: Deletion only
- **WHEN** the push only deletes refs
- **THEN** no documentation capture runs

### Requirement: REQ-GATE-21 Addons start processes only through the port
The checks SHALL fail when a source file in an addon or in `agent-client` imports `node:child_process` or `child_process`, naming the file and pointing to the process port (REQ-PORT-11).

#### Scenario: Addon imports child_process
- **WHEN** a file in an example addon imports `node:child_process`
- **THEN** the check fails naming the file and the process port

#### Scenario: Host may spawn
- **WHEN** a file in `engine` or `cli` imports `node:child_process`
- **THEN** this check does not report it
