# Spec Delta

## ADDED Requirements

### Requirement: REQ-TKIT-08 Public addon conformance
The SDK testing entry SHALL expose verifyAddon({ manifest, fixtures, supportedApiVersions }) returning structured per-check results for manifest validity, supported versions, lazy loading, serialization, headless execution, errors, cancellation and declared views.

#### Scenario: Valid external consumer
- **WHEN** a disposable consumer imports only public exports and runs a valid fixture
- **THEN** checks pass without TTY or real credentials and JSON envelopes agree with logical results

#### Scenario: Invalid package
- **WHEN** the manifest is invalid or the API unsupported
- **THEN** the report retains the SDK validation code and no handler runs

#### Scenario: Misbehaving loader
- **WHEN** a fixture eagerly loads a view, fails cancellation or returns unserializable data
- **THEN** the corresponding check fails with a safe identifier and missing required evidence cannot pass

### Requirement: REQ-TKIT-09 Published compatibility evidence
The conformance matrix SHALL pin concrete host, SDK and addon versions, exercise a previously published compatible addon on the current host and test the reverse pairing where declared supported.

#### Scenario: Published consumer
- **WHEN** a compatible previous addon is installed outside workspace links
- **THEN** the report identifies exact artifacts and execution results for both supported directions

#### Scenario: Missing artifact
- **WHEN** the registry is offline or a required release cannot be obtained
- **THEN** the matrix reports incomplete evidence and cannot substitute a workspace link or mark the pair passed
