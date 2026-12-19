# Spec Delta

## ADDED Requirements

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
