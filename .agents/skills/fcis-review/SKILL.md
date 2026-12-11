---
name: fcis-review
description: Review code, diffs, pull requests or whole codebases against Flow-First FCIS (Functional Core, Imperative Shell) and produce prioritized, evidence-backed findings. Use when asked to review, audit, "revisar", "auditar", check conformance to FCIS / flow-first, assess an agent-generated change before merge, or plan an incremental migration of legacy code toward FCIS. Finds effects leaking into the core, exceptions used for expected failures, missing authorization or concurrency control, flows scattered across pass-through layers, weakened tests and flow.mmd/spec drift.
---

# FCIS review

Review is a reading of the code against the pattern defined in the `flow-first-fcis` skill. Load it (at least its *rules*), and the language skill for the project (e.g. `flow-first-fcis-kotlin`), which lists language-specific traps. This skill adds the procedure, the checklist and the report format.

Your output is **findings**: each one cites a location, the rule it breaks, the concrete risk, and a minimal fix. A finding without evidence from the code is a guess; leave it out or flag it as a question.

## Procedure

1. **Scope.** Establish what is under review: a diff (`git diff <base>...HEAD`), a PR, a slice, or the whole repository. For a diff, review the changed slices fully, not only changed lines: a violation is often in what the diff did *not* update (flow, spec, tests).
2. **Contract.** Read the spec / slice README / OpenSpec change and `flow.mmd` for each slice in scope. List the requirement IDs and the failure contract. Missing contract is itself a finding.
3. **Trace each flow.** For every use case in scope, walk the shell orchestrator top to bottom beside `flow.mmd`. Tag each statement P / D / E / F. Mismatches between code order and diagram, or untagged branches, are findings.
4. **Apply the checklist** below to every slice in scope. Every item gets a verdict: ok, finding, or n/a.
5. **Run the gates** when you can (build, lint, tests, boundary checks) and record actual results. A review that claims tests pass without running them is invalid; say "not run" instead.
6. **Report** using the format below. Done when every slice in scope has every checklist item resolved.

## Checklist

### Core purity
- Core functions take inputs as parameters and return values/typed failures.
- No DB/HTTP/filesystem/messaging clients, ORMs or framework types imported in core modules.
- No hidden non-determinism: current time, random, UUID generation, env/config reads, global mutable state, singletons.
- No logging/metrics in core (return data the shell can log).
- Inputs are not mutated; returned values are new.
- Core tests need no mocks. A mock in a core test is evidence of a leaked effect.

### Flow and shell
- One readable orchestrator per use case whose statement order matches `flow.mmd`.
- Every external call's failure is handled and mapped; none silently swallowed or turned into success.
- Success is reported only after the commit is confirmed; events are published only after commit (or via outbox).
- Transport adaptation (HTTP/CLI parsing, status mapping) separate from orchestration when there are several entry points.
- Flows do not call other flows' handlers.

### Failures and types
- Expected failures are typed results/sum types, not exceptions, nulls or strings.
- Exhaustive matching on states/failures (no catch-all `else` hiding new cases).
- Ids/units with distinct types where mixing is plausible; validated constructors cannot be bypassed.
- Untrusted data (request, DB rows, messages, external APIs) validated at the boundary.
- Broad exception catches do not hide infrastructure errors as domain outcomes.

### Security and consistency
- Actor identity comes from authentication, never from the payload.
- Authorization checked before any data is exposed or changed; not-found and forbidden indistinguishable when required.
- Read queries filter by access rights in the query.
- Write flows have an explicit concurrency strategy (version compare-and-set, lock, constraint) and the save checks affected rows.
- Retryable operations have idempotency; no transaction held across slow remote I/O.
- No sensitive data in logs or error responses.

### Structure
- Code organized **layer > domain** (`domain/<domain>/models/`, `domain/<domain>/decisions/<flow>/`, `application/<domain>/flows/<flow>` [or `usecases/`], `adapters/{inbound,outbound}`, `bootstrap/`); no `domain/exceptions/`, no `common`/`utils`/`BaseService` born from textual coincidence.
- Layer boundaries respected: `adapters/inbound` does not bypass `application/` to call `adapters/outbound`; `application/` does not import `adapters/inbound`, HTTP transport types, or raw driver exceptions.
- No pass-through layers (`Controller → Service → UseCase → Repository` where middle layers only forward).
- Interfaces exist only for real substitution or boundaries (concrete-first outbound calls).

### Evidence and artifacts
- Each requirement maps to tests; tests reference requirement IDs.
- Properties exist where invariants exist, and derive from the rule rather than re-implementing it.
- Integration tests cover rejected-path-writes-nothing and version conflict for write flows.
- Acceptance scenarios exist for observable behavior, tagged with requirement IDs, in the separate acceptance project.
- `flow.mmd`, spec and traceability table updated with behavioral/flow changes.
- **Guardrail regression**: in a diff, look specifically for deleted or loosened assertions, `@Disabled`/skipped tests, relaxed lint/type configs, new suppressions, widened types, lowered thresholds. Each is a blocker unless justified in the design.

## Severity

- **Blocker**: security or data-integrity risk (missing authz, lost updates, success on failed write, sensitive data leak), or weakened guardrails.
- **Major**: architectural violation that will spread or hides bugs (effects in core, exceptions for expected failures, missing failure mapping, untested write path, flow/spec drift on a behavioral change).
- **Minor**: locality and readability (unneeded abstraction, opaque chaining, naming outside the ubiquitous language).
- **Question**: something that looks wrong but depends on intent you cannot verify.

## Report format

```markdown
# FCIS review — <scope>

## Summary
<2-4 sentences: overall conformance, top risks, merge recommendation>

## Gates
| Gate | Command | Result |
|---|---|---|
| <tests> | `<cmd>` | <passed / failed: detail / not run: reason> |

## Findings
### [Blocker] <short title>
- **Where**: `path/to/file.ext:L42-L58`
- **Rule**: <rule from flow-first-fcis, e.g. "Effects at the edges">
- **Risk**: <concrete consequence>
- **Fix**: <minimal change, code sketch if useful>

## Checklist coverage
| Slice | Purity | Flow | Failures | Security | Structure | Evidence |
|---|---|---|---|---|---|---|
| orders/cancel | ok | 1 major | ok | 1 blocker | ok | 1 major |
```

## Legacy migration

When the scope is a legacy codebase that does not follow the pattern, the user usually needs a plan, not a list of hundreds of violations. Read [references/legacy-migration.md](references/legacy-migration.md) and produce the migration plan it describes alongside the top findings.
