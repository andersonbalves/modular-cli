# Governance reference

Contents: 1. Who governs what · 2. AGENTS.md · 3. CI gates · 4. Core-boundary automation · 5. Definition of Done

## 1. Who governs what

- The **skill** governs how the agent works.
- **AGENTS.md** governs the conventions of that repository (short, normative, points to longer docs).
- **OpenSpec** (when present) governs the behavioral change cycle.
- **CI** enforces what is automatically checkable.

Keep instructions in one place each; divergent copies drift.

## 2. AGENTS.md

When a repository adopts the pattern and has no architecture rules yet, start from [../assets/AGENTS.md](../assets/AGENTS.md) and fill *Project specifics* with the language rules (nullability, exceptions, runtime validation, strict configs), gate commands, slice locations and how to run the acceptance project. Merge into an existing AGENTS.md rather than replacing it.

## 3. CI gates

| Gate | When | Criterion |
|---|---|---|
| Format, lint, types | Every change | No regression or unauthorized bypass |
| Build | Every change | Build and contracts valid |
| Unit | Every code change | All relevant pass |
| PBT | Rules with invariants | Properties pass; failures reproducible |
| Integration | Effect changes or matching risk | Transaction, concurrency, contract validated |
| Acceptance | Post-deploy | `@smoke` on every deploy; regression before promotion |
| OpenSpec validation | Behavior/spec changes | Format and structure valid |
| Mermaid | Modified diagrams | Valid syntax with pinned renderer |
| Artifacts and links | Slice change | Minimal mapping present or exception recorded |
| Core dependencies | Every relevant diff | No forbidden imports / known effects in core |
| Security | At least boundary changes | No new blocking vulnerabilities accepted implicitly |
| Mutation / long suites | Scheduled or critical domain | Regressions investigated |
| Semantic review | Every relevant change | Contract, code, tests and flow coherent |

Pin tool and dependency versions. Use the strictest configuration compatible with the codebase; progressive rollout is fine for legacy, but a change must not worsen the baseline.

## 4. Core-boundary automation

Classify `domain/` as core and enforce the 4-layer dependency matrix (`domain` → `domain` only; `application` → `domain` + `adapters/outbound`; `adapters/inbound` → `application` + `domain`; `adapters/outbound` → `domain`; `bootstrap` → all) with forbidden imports: HTTP frameworks, DB clients, ORMs, filesystem/network I/O, logging, global time and randomness sources. Prefer a compile-time boundary (separate module/package with no such dependencies) when the team wants hard isolation; otherwise an architecture test or lint rule. Indirect dependencies and dynamic calls can escape, so combine with tests and review.

For artifact presence, keep a convention or small manifest mapping slice code, spec and diagram. A change check can ask for explicit confirmation that the flow did not change rather than forcing cosmetic `flow.mmd` edits. Automated checks are signals, not proof.

## 5. Definition of Done

- [ ] Relevant requirements approved; observable criteria defined.
- [ ] Flow understandable without unnecessary navigation; failures mapped.
- [ ] Core/shell boundary preserved.
- [ ] Invariants represented by types or proportional validators/tests.
- [ ] Authorization, consistency and concurrency verified where pertinent.
- [ ] Regression/acceptance tests and pertinent properties pass.
- [ ] Diagrams, specs, code and tests coherent.
- [ ] CI green with real results recorded; exceptions and risks reviewed.
- [ ] Spec change consolidated at the right moment of the workflow.
