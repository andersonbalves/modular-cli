# Spec Delta

## ADDED Requirements

### Requirement: Verify documentation scenarios before push (REQ-GATE-17)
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
