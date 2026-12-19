## MODIFIED Requirements

### Requirement: REQ-GATE-06 Package boundaries
The checks SHALL fail when a package depends on one outside its allowed set. Addons: `sdk`, `tui-components`, `acp-kit`. Modules: `module-api`, `sdk`, `tui-components`. `engine`: `sdk`, `module-api`. `module-api`: `sdk`. `tui-components`: `sdk`, `ui-core`. The example library `acp-kit`: `sdk`, `tui-components`. `ui-core`: none. `sdk`: `ui-core`, from its testing entry only. Besides those, only `cli` MAY depend on `ui-core`.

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
- **WHEN** a file in `acp-kit` imports `@modular-cli/ui-core`
- **THEN** the check fails naming `acp-kit`, `ui-core` and the allowed set

### Requirement: REQ-GATE-21 Addons start processes only through the port
The checks SHALL fail when a source file in an addon or in the example library `acp-kit` imports `node:child_process` or `child_process`, naming the file and pointing to the process port (REQ-PORT-11).

#### Scenario: Addon imports child_process
- **WHEN** a file in an example addon imports `node:child_process`
- **THEN** the check fails naming the file and the process port

#### Scenario: Host may spawn
- **WHEN** a file in `engine` or `cli` imports `node:child_process`
- **THEN** this check does not report it
