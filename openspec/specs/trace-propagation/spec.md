# trace-propagation Specification

## Purpose
Connects CLI traces to the traces of the corporate services the CLI calls, by recording outgoing HTTP calls as client spans and sending W3C trace context only to known hosts.

## Requirements

### Requirement: REQ-PROP-01 Client spans for outgoing HTTP
Every outgoing `fetch` made during a command, by the host or an addon, SHALL be recorded as a client span child of the active span, with method, sanitized URL (no query string), host, response status or error, and duration, without the addon doing anything.

#### Scenario: Addon fetch recorded
- **WHEN** an addon calls `auth.fetch` or global `fetch` inside its span
- **THEN** a client span with method, host and status is recorded as a child of the addon span

#### Scenario: Network error
- **WHEN** the request fails before a response
- **THEN** the client span has status error and the error type

### Requirement: REQ-PROP-02 Injection only for propagation targets
The host SHALL add `traceparent` (and `tracestate` when present) to requests whose host matches a policy propagation target, and SHALL NOT add trace headers to any other host.

#### Scenario: Corporate host
- **WHEN** an addon calls a host listed in `propagationTargets`
- **THEN** the request carries `traceparent` with the command's trace id and the client span id

#### Scenario: Third-party host
- **WHEN** an addon calls a host not listed
- **THEN** the request carries no `traceparent` or `tracestate`

#### Scenario: Existing header kept
- **WHEN** the request already has a `traceparent` header set by the addon
- **THEN** the host does not overwrite it

### Requirement: REQ-PROP-03 Sampled flag
The `traceparent` flags SHALL reflect the execution's sampling decision (`01` sampled, `00` not sampled).

#### Scenario: Not sampled
- **WHEN** the execution was not sampled
- **THEN** injected headers carry flags `00`

### Requirement: REQ-PROP-04 Propagation reaches the server trace
A request to a propagation target SHALL let the server continue the same trace: the trace id received by the server SHALL equal the trace id exported for the command.

#### Scenario: End to end
- **WHEN** an addon calls the stub service listed as a propagation target and the telemetry is exported
- **THEN** the trace id recorded by the stub equals the trace id in the emulated Datadog collector's output
