# Spec Delta

## ADDED Requirements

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
