# Architecture reference

Contents: 1. Core vs shell · 2. Dependencies · 3. Pipelines · 4. Transactions and external effects · 5. Typing as governance · 6. DDD, layer > domain, and flows · 7. MVC · 8. Adoption profiles · 9. Tradeoffs · 10. Relation to other styles

## 1. Core vs shell

FCIS separates **what must happen** from **how to make it happen in the outside world**.

```mermaid
flowchart LR
    IN["External input"] --> S1["Shell: decode, build context"]
    S1 --> C["Core: validate, decide, transform"]
    C --> D{"Valid decision?"}
    D -->|No| E["Shell: translate failure"]
    D -->|Yes| S2["Shell: execute decision"]
    S2 --> O["Observable output"]
    S2 -->|I/O failure| E
```

### Functional core

Receives every value it needs by parameter and returns values or typed failures determined only by those arguments. It holds:

- semantic validation and deterministic normalization;
- pricing, discounts, eligibility, business policies;
- aggregate state transitions;
- authorization decisions computed from actor, resource and policy data;
- domain events or effect *intentions* returned as data;
- deterministic projections and mappings.

Conceptual contract:

```text
decide(state, command, explicit context) -> Result<Decision, DomainError>
Decision = new_state + optional events/intentions
```

Events returned by the core describe a *proposed* transition. They become publicly observable only after the shell commits successfully. Never report success from the pure decision while persistence can still fail.

The criterion is the observable contract, not syntax: a method on an object, or a loop with a local mutable accumulator, is still pure if it has no observable effect beyond its result.

### Imperative shell

Adapts the outside world to domain language and runs effects in order:

- parses HTTP / CLI / message / event input;
- authenticates and builds a trusted context (actor identity comes from auth, never from the payload);
- loads state, policies, external data;
- calls core functions and interprets their results;
- performs writes, transactions, publishing, external calls;
- maps errors to responses; logs and emits metrics without leaking sensitive data.

The shell is not one giant function. It can be small imperative steps with clear contracts, and it may call the core several times, interleaving reads and decisions when a rule needs more data. The boundary is the *nature of the operation*, not a folder named `shell`.

## 2. Dependencies

```mermaid
flowchart TD
    ENTRY["adapters/inbound (HTTP / Messaging / CLI)"] --> ORCH["application/&lt;domain&gt;/flows/&lt;flow&gt;"]
    ORCH --> CORE["domain/&lt;domain&gt;/{models,decisions}"]
    ORCH --> IO["adapters/outbound (concrete-first)"]
    IO --> EXT["DB, services, queues"]
    IO --> CORE
```

Arrows are code dependencies, not time order. `domain/` imports no HTTP framework, DB client, ORM, transport, logger, or global clock/random source, and has no `domain/exceptions/`. `application/` depends on `domain/` and `adapters/outbound/`, never on `adapters/inbound/` or `bootstrap/`. `adapters/inbound/` depends on `application/` and `domain/`, never directly on `adapters/outbound/`. `adapters/outbound/` translates driver-specific exceptions into typed outcomes so `application/` stays decoupled from infrastructure drivers.

A `ports/` interface per query or a DTO `mappers/` layer is not required. Concrete outbound adapters called directly from `application/` are the default. Introduce an abstract contract only when there is real substitution, more than one implementation, or an important architectural boundary.

## 3. Pipelines

A pipeline is a readable sequence of named steps: not necessarily a stream, a fluent chain or an event bus. A simple handler MAY be the orchestrator itself. When the same flow has several entry points (HTTP, job, CLI), extract the orchestration away from transport adaptation so every entry point calls the same orchestrator.

Non-linear flows are still flows: branches, fan-out/fan-in, batches, retries, compensations and state machines are drawn and coded explicitly. Do not disguise conditional paths as a linear chain if that hides important conditions.

Ordering guidance:

- Cheap, context-free validation can run before any I/O.
- Authorization that depends on the resource needs the resource loaded first.
- For reads, access filters belong in the query itself (or are applied before any data is exposed).
- A plain CRUD MAY use parameterized queries directly; add core steps only when invariants demand them.

## 4. Transactions and external effects

A pure decision does not solve the race between *load* and *persist*. For write commands pick, according to the requirement:

- a transaction with row lock, or optimistic version control (compare-and-set: `UPDATE ... WHERE id = :id AND version = :expected`, require exactly one affected row);
- uniqueness, foreign key and check constraints protecting invariants in the database too;
- a durable idempotency key when the operation can be retried by clients;
- a transactional outbox when a write and an event publication must stay consistent;
- idempotent consumers, bounded retry policy, dead-letter handling for permanent failures;
- saga/compensation only when a local transaction cannot cover the needed effects.

Avoid holding transactions open across slow remote I/O. The concurrency policy, required consistency and the interpretation of an uncertain commit are part of the spec. If authorization depends on an externally revocable policy, the aggregate version alone does not protect it; define the required consistency.

## 5. Typing as governance

Guarantee ladder: climb only as far as the problem justifies.

1. Distinct types for ids and units that must not mix (`OrderId`, `CustomerId`, `Money`).
2. Validated constructors for local invariants (non-zero id, valid amount, normalized email). Make the raw constructor unreachable from outside the module.
3. Sum types + product types for data per state, instead of combinations of flags, strings and inconsistent optionals.
4. Dedicated types for absence, expected failures and outcomes.
5. Simple transition functions, or typestate when the lifecycle and allowed operations truly benefit from static guarantees.
6. Runtime validation of untrusted data at every entry: requests, persistence, messages, external APIs.
7. Cross-record invariants protected by transactions and constraints. Do not attribute to the compiler guarantees that depend on the outside world.

Exhaustive matching over a closed set of states means adding a new state forces every decision to be revisited: lean on it.

Equivalence across languages is of *intent*, not strength: you do not reproduce Rust ownership in Python. The language skill states what each guarantee looks like locally and where it is shallow (shallow `copy`, `readonly`, `frozen`).

## 6. DDD, layer > domain, and flows

Take from DDD what helps model the business: ubiquitous language, bounded contexts, entities and value objects, aggregates where there are consistency boundaries, invariants and policies. Code, diagrams and specs share vocabulary. Not every concept needs a class.

Organize **layer > domain** (`domain/`, `application/`, `adapters/{inbound,outbound}/`, `bootstrap/`). Inside `domain/` and `application/`, group by domain first and then by role (`domain/<domain>/models/`, `domain/<domain>/decisions/<flow>/`, and `application/<domain>/flows/<flow>/`, with `usecases/` as an accepted alternative). Each flow directory colocates its orchestrator, `flow.mmd`, and `README.md`, serving as the unit of change and context for an agent.

Sharing policy:

- Share types and invariants between flows of the same domain in `domain/<domain>/models/` when they must stay semantically identical.
- Do not extract `common`, `utils` or `BaseService` because of textual coincidence.
- Flows do not call other flows' handlers. Extract the domain operation into `domain/<domain>/decisions/` or compose explicitly in an orchestrator.
- Across contexts: public contracts, ids or events, with concept translation where needed.
- Cross-cutting infrastructure (config, connections, observability) lives in `bootstrap/` or `adapters/outbound/` and is wired explicitly.

Small projects can use one file per flow and a single context diagram.

## 7. MVC

With an MVC framework: the inbound controller (`adapters/inbound/http/`) receives input and calls the flow orchestrator (`application/<domain>/flows/<flow>/`); the domain (`domain/<domain>/{models,decisions}`) holds data and pure rules; outbound adapters (`adapters/outbound/`) handle persistence; the controller/view formats output. Keeping controllers thin does not justify a `Service` that forwards to a `UseCase` that forwards to a `Repository`.

## 8. Adoption profiles

| Profile | Minimum |
|---|---|
| Trivial CRUD | Validation, authorization, explicit query/write, a test, short contract; context-level diagram is enough |
| Use case with rules | Separate core, domain types, scenarios, slice `flow.mmd`, PBT where invariants exist |
| Critical or distributed flow | All above + consistency requirements, real-infra integration tests, idempotency, observability, risk review |

A project does not gain layers because a use case got complex. It needs more clarity about rules, boundaries and guarantees, which may call for genuinely useful modules and abstractions.

## 9. Tradeoffs

| Benefit | Cost / risk | Mitigation |
|---|---|---|
| Local reasoning | Duplication between slices | Share concepts with common semantics |
| Pure core, cheap tests | Data adaptation and copies | Proportional modeling; conversions only at boundaries |
| Control through types | Sophistication, entry barrier | Start with enums and wrappers; typestate on demand |
| Explicit flow | Big shell, artificial linearity | Extract sub-flows and decisions; represent real concurrency |
| Mermaid docs | Drift and upkeep | Few levels; review diagrams with the diff |
| SDD and gates | Ritual on small tasks | Light profile for changes without behavioral impact |
| PBT | Biased generators, weak properties | Independent review, boundaries, persisted counterexamples |
| Real integration tests | Slower | Impact-based selection, parallelism, periodic suites |
| Concreteness | Coupling to an I/O implementation | Extract a boundary when a concrete requirement appears |

## 10. Relation to other styles

- **Clean Architecture**: compatible dependency direction; FCIS avoids automatic multiplication of layers, DTOs, mappers and interfaces that add little understanding.
- **OOP**: immutable objects, pure methods and composition are compatible. Inheritance, shared mutable state and implicit collaboration need care.
- **Procedural**: direct orchestration suits the shell; procedures mixed with global state and hidden rules do not.
- **Event-driven / streaming**: FCIS applies per step; the system flow must make eventual consistency, ordering, duplicates and retries explicit.
- **Plain pipeline without DDD**: enough for rule-free CRUD. Do not invent aggregates and domain services without need.
