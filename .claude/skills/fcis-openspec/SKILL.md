---
name: fcis-openspec
description: Run the OpenSpec spec-driven change cycle (proposal, specs, design, tasks, apply, archive) for a Flow-First FCIS project, adding what FCIS needs to each artifact - requirement IDs, failure/authorization/concurrency scenarios, the planned Mermaid pipeline and core/shell split in design.md, test-first tasks, Gherkin acceptance mapping, and traceability reconciliation on archive. Use when an FCIS project has an openspec/ directory and the user proposes, specs, designs, applies, verifies or archives a change, or asks to set up openspec/config.yaml for flow-first. Complements the generic openspec-* skills with the FCIS content.
---

# FCIS × OpenSpec

OpenSpec governs the **behavioral change cycle**; `flow-first-fcis` governs **how the code is shaped**. This skill says what FCIS content goes into each OpenSpec artifact and when. Load `flow-first-fcis` (and the language skill) for implementation. When the generic `openspec-*` skills are available, use them for the mechanics (commands, artifact creation order) and this skill for the content.

The OpenSpec CLI evolves. Before writing artifacts, check the installed version's own guidance (`openspec --help`, `openspec instructions <artifact> --change <name>` when available) and match its format exactly. Inventing markers its validator does not understand breaks the cycle.

## Sources of truth

| Artifact | Answers | Authority |
|---|---|---|
| `openspec/specs/**/spec.md` | What behavior must exist? | Normative, approved |
| Change delta (`openspec/changes/<id>/specs/`) | What will change? | Proposal until archived |
| Gherkin feature (acceptance project) | What happens in this example? | Evidence of the spec, never a competing source |
| `flow.mmd` in `application/<domain>/flows/<flow>/` | How does data travel through the implementation? | Explanatory model of the realized architecture |
| Code (core/shell) | How is it implemented? | The implementation |
| Tests | What was verified? | Executable evidence, not new requirements |
| `design.md` / ADR | Why this technical decision? | Rationale and tradeoffs |

Keep the canonical spec in `openspec/specs/`. The slice README links to it with requirement IDs instead of duplicating a second spec.

## Artifact content

### proposal.md
Problem, capabilities affected, scope, **non-goals**, impact, risk level (trivial CRUD / rules / critical-distributed, from the adoption profiles in `flow-first-fcis`). The risk level sets how much evidence the rest of the change needs.

### specs (delta)
- One requirement per observable behavior, with a stable ID in the title: `### Requirement: Cancel eligible order (REQ-CAN-01)`.
- Normative wording (`SHALL`/`MUST`) for the behavior; scenarios as `#### Scenario:` with `WHEN`/`THEN`/`AND` bullets.
- Cover, beyond the happy path: each expected failure and its external result, authorization (including no-leak not-found), concurrency (changed between read and write), infrastructure failure (never reported as success), idempotency/retry when relevant, privacy.
- Invariants that hold across scenarios as their own requirements; they become properties in PBT.

### design.md
Add the section in [assets/design-section.md](assets/design-section.md):
- planned pipeline as Mermaid with P/D/E/F nodes (it becomes the slice `flow.mmd` on apply);
- input/output and domain types, states and transitions;
- core functions (pure, with signatures) vs shell steps (effects);
- failure mapping table;
- transaction boundary and concurrency strategy;
- test strategy: units, properties, integration, acceptance scenarios with tags;
- exceptions to the architecture rules, justified.

### tasks.md
Small tasks per behavior, each naming the requirement IDs, the evidence written first, and the artifacts to update. Shape:

```markdown
- [ ] REQ-CAN-01/02: write failing unit tests for the pure transition; implement it; add identity/no-repeat properties
- [ ] REQ-CAN-03: authorization check in orchestrator + external no-leak mapping; integration test
- [ ] REQ-CAN-04/05: integration tests for version conflict and DB failure; implement conditional save
- [ ] Acceptance: feature scenarios tagged @REQ-CAN-01..03 in the acceptance project
- [ ] Write/update flow.mmd and slice README traceability; verify every path
- [ ] Run all gates; record commands and results
```

## Apply

Follow the `flow-first-fcis` workflow from step 4 per task: red → green → refactor, core first, then shell, integration, acceptance. Copy the design's Mermaid into `application/<domain>/flows/<flow>/flow.mmd` and keep it matching the code. Check tasks off only after their evidence runs green, and record the commands and real results.

If implementation reveals the spec is wrong or incomplete, stop and reconcile the delta with the user before changing approved behavior. Do not let code or tests silently become the new spec.

## Verify and archive

Before archiving, confirm:
- every requirement in the delta has evidence (test names / feature tags) in the slice traceability table;
- Gherkin scenarios mirror the spec scenarios and share their IDs, with no conflicting rules;
- `flow.mmd` matches the final code; design exceptions are recorded;
- `openspec validate <change>` (strict mode if available) passes;
- obsolete docs, scenarios or diagrams made stale by the change are removed or updated.

Then archive through the OpenSpec workflow so the delta merges into `openspec/specs/`.

## Project setup

To configure a project for this cycle, merge [assets/config.yaml](assets/config.yaml) into `openspec/config.yaml`, preserving existing settings and adjusting syntax to the installed version. Start with the default `spec-driven` schema. Fork a custom schema (`openspec schema fork spec-driven flow-first`) only when a separate flow-planning artifact has proven its value; otherwise keep the flow in `design.md`.
