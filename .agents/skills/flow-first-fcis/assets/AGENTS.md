# Architecture rules — Flow-First FCIS

Before editing, read the spec, the Mermaid flow, the tests and the local conventions of the affected slice. Identify the requirements and keep the change in scope.

## Rules

1. Write explicit pipelines of input, decision, effect and output.
2. Keep deterministic rules apart from I/O, clock and randomness; pass those values into the core.
3. Use domain types and explicit results for invariants and expected failures. Validate untrusted input at the boundaries.
4. Organize **layer > domain** (`domain/<domain>/{models,decisions}`, `application/<domain>/flows/<flow>`, `adapters/{inbound,outbound}`, `bootstrap/`); add interfaces and abstractions only for a concrete need. Reuse only cohesive responsibilities.
5. Keep the core free of hidden effects and global mutable state.
6. Keep types, lint, compiler, tests and static analysis at full strength; justify unavoidable exceptions in the design decision.
7. For behavioral changes, update requirements and tests; for flow changes, update the affected diagrams.
8. Write regression evidence before fixing a bug when feasible. Run property, integration, contract and acceptance tests according to risk.
9. State and protect transaction boundaries, authorization, concurrency and retry strategies. Keep sensitive data out of logs.
10. Report only results you observed by running them; state gaps explicitly.

## Process

- Identify contract, invariants, inputs/outputs and failure paths.
- Show the planned flow (OpenSpec design when available).
- Implement in small Red → Green → Refactor increments.
- Keep each flow's Mermaid diagram next to its orchestrator in `application/<domain>/flows/<flow>/` and in sync.
- When a test or contract seems wrong, raise the ambiguity before changing approved behavior.
- Run the project gates; review the diff; report evidence, remaining risks and justified exceptions.

## Project specifics

<!-- Fill per project: language rules (nullability, exceptions, runtime validation, strict configs), gate commands, slice locations, acceptance project location and how to run it. -->
