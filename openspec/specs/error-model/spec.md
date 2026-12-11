# error-model Specification

## Purpose

Defines the single failure shape shared by addons, modules and the host, the exit code table, the SDK-owned error codes and the `--json` envelope that scripts and CI rely on.

## Requirements

### Requirement: REQ-ERR-01 CliError is immutable data
A `CliError` SHALL be a plain, frozen data record with `_tag: "CliError"`, `category`, `code`, `message`, `recoverable`, and optional `hint`, `details` (string, number or boolean values) and `cause`. It SHALL be recognizable by its `_tag` across duplicated SDK copies and SHALL NOT depend on `instanceof`.

#### Scenario: Recognized across copies
- **WHEN** a value created by one copy of the SDK is checked by the guard of another copy
- **THEN** the guard returns true

#### Scenario: Immutable
- **WHEN** code tries to change `code` on a created `CliError`
- **THEN** the value is unchanged

### Requirement: REQ-ERR-02 Error categories and exit codes
The SDK SHALL define seven categories with fixed exit codes: `INTERNAL` 1, `VALIDATION` 2, `AUTH` 3, `NOT_FOUND` 4, `CONFLICT` 5, `NETWORK` 6, `CANCELLED` 130. Success SHALL be exit code 0, and every `CliError` SHALL map to exactly one exit code through its category.

#### Scenario: Total mapping
- **WHEN** the exit code is computed for any generated `CliError` (property test)
- **THEN** it is the code of its category and never 0

#### Scenario: Cancellation
- **WHEN** a command is cancelled by the user
- **THEN** the error has category `CANCELLED` and exit code 130

### Requirement: REQ-ERR-03 Error code format
An error `code` SHALL be UPPER_SNAKE_CASE (`^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$`). Codes are the stable, machine-readable identifier: renaming or removing an SDK-owned code is a breaking change, while `message` and `hint` text MAY change in any release.

#### Scenario: Invalid code is rejected by the type and the guard
- **WHEN** a `CliError` record has code `not-found`
- **THEN** it fails type checking and the runtime guard reports it as invalid

### Requirement: REQ-ERR-04 Recoverability
`recoverable` SHALL default to true for every category except `INTERNAL`, which SHALL always be false regardless of options.

#### Scenario: Internal is never recoverable
- **WHEN** an `INTERNAL` error is created with `recoverable: true`
- **THEN** its `recoverable` is false

### Requirement: REQ-ERR-05 SDK-owned error codes
The SDK SHALL own the codes `INVALID_MANIFEST`, `UNSUPPORTED_API_VERSION`, `RESERVED_COMMAND_ROOT`, `COMMAND_OUTSIDE_NAMESPACE`, `SCHEMA_VALIDATION_FAILED` (VALIDATION); `CAPABILITY_DENIED`, `NO_SESSION`, `INSUFFICIENT_SCOPES`, `SESSION_EXPIRED` (AUTH); `REQUEST_FAILED` (NETWORK); `OPERATION_CANCELLED` (CANCELLED); `UNEXPECTED_FAILURE`, `ASYNC_SCHEMA_IN_SYNC_PARSE`, `SCHEMA_VALIDATOR_CRASHED` (INTERNAL).

#### Scenario: Catalog is exported
- **WHEN** an author reads the exported code catalog
- **THEN** each code above is listed with its category

### Requirement: REQ-ERR-06 Messages are PT-BR
Every SDK-owned message and hint SHALL be written in PT-BR. Consumers SHALL branch on `code` and exit code, never on message text.

#### Scenario: Schema failure message
- **WHEN** boundary decoding fails
- **THEN** the hint is `Verifique os parâmetros informados ou execute com --help.`

### Requirement: REQ-ERR-07 Boundary decoding never throws
The SDK SHALL decode untrusted input with any Standard Schema validator and return `Ok` with the output or `Err` `VALIDATION/SCHEMA_VALIDATION_FAILED` listing each issue as `path: message`. An async schema in the sync decoder SHALL return `INTERNAL/ASYNC_SCHEMA_IN_SYNC_PARSE`; a validator that throws or rejects SHALL return `INTERNAL/SCHEMA_VALIDATOR_CRASHED`.

#### Scenario: Issues with paths
- **WHEN** input fails two fields `user.name` and `age`
- **THEN** the message contains `user.name: ` and `age: ` entries separated by `; `

#### Scenario: Crashing validator
- **WHEN** the schema's validate function throws
- **THEN** the async decoder returns `Err` `INTERNAL/SCHEMA_VALIDATOR_CRASHED` with the thrown value as `cause`

#### Scenario: Never throws
- **WHEN** any input is decoded with any schema behavior (property test)
- **THEN** the decoder returns a `Result` and never throws

### Requirement: REQ-ERR-08 JSON envelope
With `--json`, stdout SHALL carry exactly one JSON document: `{"schemaVersion":1,"ok":true,"data":...,"message"?}` on success or `{"schemaVersion":1,"ok":false,"error":{"category","code","message","hint"?,"details"?,"source"}}` on failure, where `source` is the addon id or `host`. The SDK SHALL publish the JSON Schema of this envelope and pure helpers that build it and the exit code from a command outcome.

#### Scenario: Failure envelope
- **WHEN** the helper receives an `Err` with `NOT_FOUND/SKILL_NOT_FOUND` from addon `skills`
- **THEN** it returns an envelope with `ok: false`, `error.code: "SKILL_NOT_FOUND"`, `error.source: "skills"` and exit code 4

#### Scenario: Envelope matches the published schema
- **WHEN** an envelope is built from any generated outcome (property test)
- **THEN** it validates against the published JSON Schema and round-trips through `JSON.stringify`/`JSON.parse` unchanged

### Requirement: REQ-ERR-09 Envelope redaction
The envelope SHALL NOT include `cause`, stack traces or `recoverable`. `details` SHALL contain only string, number and boolean values; any other value SHALL be omitted.

#### Scenario: Cause is dropped
- **WHEN** an `INTERNAL/UNEXPECTED_FAILURE` error with an `Error` cause is turned into an envelope
- **THEN** the serialized envelope contains no `cause` and no stack text
