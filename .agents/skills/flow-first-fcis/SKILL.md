---
name: flow-first-fcis
description: Flow-First FCIS (Functional Core, Imperative Shell) architecture for building services, APIs, CRUDs, CLIs, jobs and apps as explicit data pipelines, with a deterministic core, effects confined to the shell, layer-first organization with domain modules and flow directories, domain types for invariants, a Mermaid flow per use case and spec→test→code traceability. Use when designing, scaffolding, implementing, extending or refactoring features in a project that follows FCIS / flow-first, or when the user asks for functional core + imperative shell, pipeline-oriented design, "núcleo funcional e shell imperativa", "arquitetura orientada a fluxo", even without naming the pattern. Load the matching language skill too (e.g. flow-first-fcis-kotlin); use fcis-review for audits and fcis-openspec when the repo has openspec/.
---

# Flow-First FCIS

A feature is a **flow**: data enters, is decoded, validated and transformed; effects happen when needed; an observable result leaves. Think of a meat grinder: what goes in, what each stage does, what comes out, and when the machine must stop. Your job is to make that flow readable in one place, keep every decision in a deterministic **core**, and push every effect to a thin **shell** that executes decisions in the right order.

The goal is local reasoning and verifiable feedback for humans and agents, not functional purity for its own sake. Classes, local mutation and plain procedures are fine when the observable contract stays pure where it should.

This skill is language-agnostic. Idioms, tooling and layout for a specific language live in its language skill (e.g. `flow-first-fcis-kotlin`); when one exists for the project's language, load it and let it override generic examples here.

## The rules

Words: **MUST** is the default rule (exceptions recorded in the design/ADR); **SHOULD** allows justified exceptions.

1. **Explicit flow.** A use case MUST expose its sequence of validations, decisions, effects and outputs. Name intermediate values in domain language rather than hiding steps in opaque chains.
2. **Core is deterministic.** Business rules MUST receive everything by parameter and return values (or typed failures). No database, network, filesystem, real clock, random, id generation, env vars, global mutable state or logging inside the core. Pass `now`, generated ids and loaded state in.
3. **Data before mechanisms.** Model the data and its state transitions before choosing interfaces, service classes or frameworks.
4. **Illegal states unrepresentable** when proportional: distinct id types, validated constructors, sum types per state instead of flag/string/nullable soups.
5. **Explicit failures.** Expected failures are part of the contract (typed results / sum types in `domain/<domain>/decisions/` or `models/`). Exceptions are for bugs and infrastructure in adapters, never for "order already shipped" (no `domain/exceptions/`).
6. **No hidden mutation.** Transformations return new values; confined local mutation is fine.
7. **Effects at the edges.** Persistence, network, clock, ids, randomness, messaging and observability live in the shell (`adapters/`).
8. **Concrete first.** Prefer functions, modules and concrete types, including concrete-first calls from `application/` to `adapters/outbound/`. Add an interface only for a real need: second implementation, real substitution, important boundary. No `Service → UseCase → Repository` pass-through chains or boilerplate `ports/`/`mappers/`.
9. **Locality.** Organize **layer > domain** (`domain/<domain>/{models,decisions}`, `application/<domain>/flows/<flow>` with `usecases/` as an accepted alternative, `adapters/{inbound,outbound}`, `bootstrap/`), keeping each flow's orchestrator, `flow.mmd`, and traceability together. Share only cohesive concepts; short duplication beats a premature `common`/`utils`.
10. **Traceability.** Semantic changes update spec, test evidence and affected flow diagrams together.
11. **Safety and consistency.** Every write flow states its authorization, input validation, atomicity and concurrency strategy according to risk.
12. **Guardrails stay up.** Compiler, linters, type checkers and tests are guardrails. Fix the code; never weaken a check, delete an assertion or loosen a type to make a change pass. Never claim something passes without running it.

## Workflow

Work through these steps for every feature, fix or refactor. Scale the ceremony with risk (see *Adoption profiles* in [architecture.md](references/architecture.md)): a trivial CRUD needs a few lines of spec and a test; a payment flow needs all of it.

### 1. Detect the project profile

Read `AGENTS.md`/`CLAUDE.md`, the build files, existing slices, test layout and CI config. Identify language, framework, persistence, test tools and whether `openspec/` exists. Existing conventions win over this skill's examples. Done when you can name the slice location, test commands and spec location the change will use.

If `openspec/` exists, also follow `fcis-openspec` for the change cycle.

### 2. Locate the slice and its contract

Find the capability, its spec (OpenSpec spec or the slice README/spec), its `flow.mmd`, its tests. For a behavioral change, write down the delta: new or changed requirements, each with a stable ID (`REQ-<AREA>-NN`) and observable scenarios, including failure, authorization and concurrency paths. For a refactor, state that the contract is preserved and which tests prove it. When the requirement is ambiguous in a way that changes behavior, ask before coding. Done when every behavior you will implement maps to a requirement or scenario.

### 3. Model the flow

Before writing production code, produce:

- **Data**: input shape, domain types, states and their transitions, output shape.
- **Failures**: the full set of expected failures and how each maps to the external contract (HTTP status, CLI exit code, message).
- **The pipeline**: ordered steps, each tagged **P** (pure transformation), **D** (decision), **E** (effect) or **F** (failure exit). Write it as the slice's `flow.mmd` using [assets/flow.mmd](assets/flow.mmd) and the conventions in [flow-diagrams.md](references/flow-diagrams.md).
- **Consistency**: transaction boundary, concurrency control (optimistic version, row lock, unique constraint), idempotency, outbox, retries, as the risk demands. See *Transactions* in [architecture.md](references/architecture.md).

Done when every arrow in the diagram leaving a D or E node has a labeled outcome, and every failure ends in an F node.

Typical write pipeline:

```text
Input -> Decode -> Validate -> Load state -> Authorize -> Decide (core) -> Persist -> Respond
```

Typical read pipeline (no rich aggregate needed for a projection):

```text
Query -> Validate/authorize -> Query/project (access filter in the query) -> Respond
```

### 4. Implement test-first, core outward

1. **Core, red → green → refactor.** Write a failing example test for the rule, implement the pure function, refactor. No mocks: the core takes values and returns values. Add property-based tests where there are invariants (identity preserved, transitions not repeatable, conservation of amounts, round-trips).
2. **Shell.** Write the orchestrator so that its statements read in the same order as `flow.mmd`. It decodes, loads, calls the core, interprets the result, performs effects, maps failures. Authentication identity comes from the transport's auth layer, never from the request body.
3. **Integration tests** for the shell with real infrastructure (real database in a container): rejected paths write nothing, version conflicts are detected, errors map correctly.
4. **Acceptance tests** for observable scenarios: a black-box Gherkin suite in a separate project that runs against a deployed environment, tagged with requirement IDs. See [testing.md](references/testing.md).

A sketch of the shape (pseudocode, translate idiomatically):

```text
# core — pure
decide_cancel(order) -> Ok(cancelled_order) | AlreadyShipped | AlreadyCancelled
can_cancel(actor, order) -> bool

# shell — orchestrator, mirrors flow.mmd
cancel_handler(db, actor, request):
    id      = parse_order_id(request.order_id)        or fail InvalidInput   # P
    loaded  = load_order(db, id)                      or fail NotFound       # E
    if not can_cancel(actor, loaded.order):           fail NotFound          # D (no leak)
    updated = decide_cancel(loaded.order)             or fail InvalidState   # P
    saved   = save_if_version(db, updated, loaded.version)                   # E
    if not saved:                                     fail Conflict
    return to_response(updated)                                              # P
```

The full worked example (requirements, diagram, traceability) is in [worked-example.md](references/worked-example.md).

### 5. Update artifacts and run the gates

Update `flow.mmd`, the spec/README and the traceability table ([assets/traceability.md](assets/traceability.md)) for whatever changed. Run the project's format, lint, type check, build, unit, property and integration tests. Done when every gate has been run and its real result observed.

### 6. Report

Report: requirements covered, files touched, commands run with their actual results, deviations from the rules with justification, and what remains unverified (e.g. acceptance suite not run against a deployed environment).

## Project layout

Organize **layer > domain** (`domain/`, `application/`, `adapters/{inbound,outbound}/`, `bootstrap/`), with `<domain>/{models,decisions}` inside `domain/` and `<domain>/flows/<flow>/` (or `usecases/`) inside `application/`. Adapt names to the language's module and test-discovery conventions:

```text
src/
├── domain/                       # Functional Core (100% pure)
│   └── orders/
│       ├── models/               # shared types, validated constructors, states
│       └── decisions/            # subpackage per decision: pure rules, typed failures (no domain/exceptions/)
│           ├── cancel/
│           └── create/
├── application/                  # Imperative Shell — use-case orchestrators
│   └── orders/
│       └── flows/                # (or usecases/ when the project prefers)
│           ├── cancel/           # orchestrator, flow.mmd, README.md (REQ IDs, traceability)
│           └── create/
├── adapters/                     # Imperative Shell — technical boundaries
│   ├── inbound/                  # by transport: http/, messaging/, cli/
│   └── outbound/                 # by technology: db/, s3/, sns/ (concrete-first)
└── bootstrap/                    # wiring, config, server start
acceptance/                       # separate project: Gherkin against a deployed env
```

Sharing policy: flows never call another flow's handler. Extract the shared domain operation or compose explicitly in the orchestrator. Across contexts, communicate through public contracts, ids or events.

## Bundled material

| File | Read when |
|---|---|
| [references/architecture.md](references/architecture.md) | Deciding core/shell boundaries, dependencies, transactions, typing, sharing, MVC, adoption profile, tradeoffs |
| [references/testing.md](references/testing.md) | Planning test evidence: TDD, PBT, integration, Gherkin acceptance project against deployed env |
| [references/flow-diagrams.md](references/flow-diagrams.md) | Writing or updating any Mermaid flow |
| [references/worked-example.md](references/worked-example.md) | You want a complete reference slice to imitate |
| [references/governance.md](references/governance.md) | Creating AGENTS.md, CI gates, core-boundary checks, Definition of Done |
| [assets/flow.mmd](assets/flow.mmd) | Template for a slice flow |
| [assets/traceability.md](assets/traceability.md) | Template for slice README with requirement → flow → evidence table |
| [assets/AGENTS.md](assets/AGENTS.md) | Template architecture rules for a repository adopting the pattern |
