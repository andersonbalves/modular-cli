# telemetry-pipeline Specification

## Purpose
Defines how the telemetry recorded during each CLI execution is sanitized, sampled, persisted locally and exported to the configured collector without adding latency to commands, and how the user's opt-out interacts with security audit events.

## Requirements

### Requirement: REQ-TEL-01 Outbox persistence
At the end of every execution with telemetry to record, the host SHALL write the execution's spans, logs and events as JSONL to a new file in `outbox/`, atomically, before the process exits. Writing SHALL NOT perform network I/O.

#### Scenario: Command produces one outbox file
- **WHEN** a command runs with telemetry enabled
- **THEN** after exit `outbox/` contains one new complete JSONL file with the command span

#### Scenario: Outbox write failure
- **WHEN** `outbox/` is not writable
- **THEN** the command's exit code and output are unchanged, and a warning is shown only with `--verbose`

### Requirement: REQ-TEL-02 Outbox size bound
The total size of `outbox/` SHALL NOT exceed the policy's limit; when a write would exceed it, the oldest files SHALL be deleted first and the number of dropped files recorded in the next file.

#### Scenario: Offline for a long time
- **WHEN** the collector is unreachable across many executions
- **THEN** `outbox/` stays within the limit and the newest data is kept

### Requirement: REQ-TEL-03 Sanitization before persistence
Before persisting, attribute values and log messages SHALL be sanitized: email addresses, bearer tokens, JWTs and values of keys matching `*token*`, `*secret*`, `*password*`, `*key*` SHALL be replaced by `[REDACTED]`; the user's home path by `~`; URL query strings removed; values of secret config fields never written.

#### Scenario: Token in a log message
- **WHEN** an addon logs `chamando com Bearer eyJ...`
- **THEN** the persisted record contains `Bearer [REDACTED]`

#### Scenario: Sanitizer is total (property)
- **WHEN** any string or attribute map is sanitized
- **THEN** the sanitizer returns a value, never throws, and the output contains no input substring matching the redaction patterns

### Requirement: REQ-TEL-04 User opt-out and audit
With `cli.telemetry.enabled: false`, the host SHALL NOT persist usage telemetry (spans, logs, `track` events). Security audit events SHALL still be persisted and exported when the policy sets `auditAlwaysOn: true`, and `config show` SHALL state that audit events remain enabled.

#### Scenario: Opt-out
- **WHEN** telemetry is disabled and a command runs without any denied permission
- **THEN** no outbox file is written

#### Scenario: Audit despite opt-out
- **WHEN** telemetry is disabled, `auditAlwaysOn` is true, and an addon reads an ungranted variable
- **THEN** an outbox file is written containing only the `security.env_denied` event

#### Scenario: Transparency
- **WHEN** the user runs `config show` with telemetry disabled and `auditAlwaysOn` true
- **THEN** the output states in PT-BR that security audit events are still sent

### Requirement: REQ-TEL-05 Sampling
The host SHALL keep or drop each execution's trace according to the policy's `sampleRate`, deciding once per execution; audit events SHALL never be dropped by sampling.

#### Scenario: Sample rate zero
- **WHEN** `sampleRate` is 0 and a command emits a `security.capability_denied` event
- **THEN** the outbox file contains the audit event and no spans

### Requirement: REQ-TEL-06 Detached worker
After writing to the outbox, the host SHALL spawn a detached worker when no worker holds the `telemetry-worker` lock, without waiting for it. The worker SHALL export files as OTLP/HTTP to the policy endpoint, retry with exponential backoff, delete a file only after a 2xx response, and exit when the outbox is empty or after its time budget.

#### Scenario: Command does not wait
- **WHEN** the collector takes 10 seconds to respond
- **THEN** the command exits as soon as its own work is done

#### Scenario: Collector down
- **WHEN** the collector is unreachable
- **THEN** files remain in the outbox and are exported by a worker started after a later execution once the collector is back

#### Scenario: Single worker
- **WHEN** two executions end at the same time
- **THEN** at most one worker runs

### Requirement: REQ-TEL-07 OTLP mapping
Exported data SHALL preserve trace and span ids, parent ids, names, start and end times, status, attributes, events and log records correlated to spans, with resource attributes `service.name=modular-cli`, `service.version`, OS and architecture.

#### Scenario: Trace arrives intact
- **WHEN** a command with an addon span is exported through both collectors
- **THEN** the emulated Datadog collector's file output contains both spans with the same trace id and the parent relation

### Requirement: REQ-TEL-08 Debug output
`--debug-telemetry` SHALL print every sanitized record to stderr as it would be persisted, without changing stdout or the exit code.

#### Scenario: JSON mode stays clean
- **WHEN** a command runs with `--json --debug-telemetry`
- **THEN** stdout is one envelope and stderr contains the sanitized records
