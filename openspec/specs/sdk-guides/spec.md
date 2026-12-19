# sdk-guides Specification

## Purpose
Guides for addon authors on the public SDK: one guide per SDK area, how a command responds, one page per block kind and error category, functional programming practices, and tutorials that link to them instead of repeating.

## Requirements

### Requirement: REQ-SDKG-01 One guide per SDK area
The Addon section SHALL contain an SDK group with one guide per SDK area: Addon definition and manifest, command definition, headless handlers, TUI views, each port of `AddonContext`, errors, `Result` helpers, input decoding and the testing kit. The build SHALL fail naming each port without a guide.

#### Scenario: Every port has a guide
- **WHEN** the SDK gains a port in `AddonContext` and the site is built without a guide for it
- **THEN** the build fails naming the port

### Requirement: REQ-SDKG-05 SDK guide content
Each SDK guide SHALL state what the area is for, show a compilable example that imports only public packages, show the fields of the area's main types as generated tables and link to the generated reference of every export it names.

#### Scenario: Port guide
- **WHEN** a reader opens the guide of the `config` port
- **THEN** it explains how an Addon declares settings and reads them, shows `ConfigPort` and `ConfigField` as generated tables and links to their reference pages

#### Scenario: Example compiles
- **WHEN** the documentation checks run
- **THEN** every SDK guide example type-checks against the current public packages, and one that does not fails naming the guide

### Requirement: REQ-SDKG-02 How a command responds
A Respostas group SHALL explain how a headless command returns a `Result` of output or `CliError` and how the Host turns it into human output on stdout and stderr, the `--json` envelope and the exit code, with pages for data, envelopes and exit codes.

#### Scenario: Same outcome, two outputs
- **WHEN** a reader opens the Respostas index
- **THEN** it shows one handler and the human and `--json` outputs it produces on success and on failure, with their exit codes

### Requirement: REQ-SDKG-06 One page per block kind and error category
The Respostas group SHALL have one page per block kind and per error category of the SDK vocabulary. The build SHALL fail naming each kind or category without a page and each page without one.

#### Scenario: Block page
- **WHEN** a reader opens the page of the `table` block
- **THEN** it shows the block's fields as a generated table, a handler that returns it, and the real terminal output of `showcase blocks --kind table`

#### Scenario: Error category page
- **WHEN** a reader opens the page of the `NOT_FOUND` category
- **THEN** it shows how to create the error, its exit code, and the real stderr and `--json` output of `showcase errors --category not-found` with exit code 4

#### Scenario: Category without a demo
- **WHEN** a reader opens the page of `CANCELLED`
- **THEN** it explains that the Host produces it on cancellation with exit code 130 and that an Addon does not return it, without a captured example

#### Scenario: New block kind
- **WHEN** the SDK vocabulary gains a block kind and no page exists for it
- **THEN** the build fails naming the kind

### Requirement: REQ-SDKG-03 Functional programming guides
A Programação funcional group SHALL explain why the SDK is built around functional programming and give good practices for Addons, each practice with a short rationale, a compilable example and, where it applies, the anti-pattern it replaces. It SHALL cover errors as values, a pure core with effects behind ports, chaining results, decoding at the boundary, immutable data, exhaustive matching and testing pure code, and link the ADRs that decided them.

#### Scenario: Errors as values
- **WHEN** a reader opens the practice on errors
- **THEN** it shows a handler that returns `err(cliError…)` next to the same logic that throws, explains what the Host does with each, and links ADR 0001

#### Scenario: Consistency with the SDK
- **WHEN** a practice names an SDK helper (for example `safeTry` or `match`)
- **THEN** the example imports it from `@modular-cli/sdk`, not from the underlying library, and type-checks

### Requirement: REQ-SDKG-04 Tutorials link instead of repeating
The tutorial pages of the Addon path SHALL keep their step-by-step role and link to the SDK, Respostas and Programação funcional guides for detail. A topic explained in a guide MUST NOT be explained again in a tutorial beyond one sentence and a link.

#### Scenario: Blocks tutorial
- **WHEN** a reader opens the headless blocks tutorial
- **THEN** it shows one handler end to end and links to the page of each block kind instead of describing every block's fields
