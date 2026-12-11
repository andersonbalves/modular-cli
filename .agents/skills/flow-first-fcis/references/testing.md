# Testing and evidence reference

Contents: 1. Roles · 2. Evidence matrix · 3. Core: TDD without mocks · 4. Property-based testing · 5. Shell: integration tests · 6. Acceptance: Gherkin project against a deployed environment · 7. When a test fails

## 1. Roles

- **SDD** drives the change from the spec.
- **BDD** expresses expected behavior as observable examples in business language.
- **TDD** is the discipline: a test that fails for the expected reason, the minimum implementation to pass, then refactor.
- **PBT** states properties that must hold for many generated inputs, with shrinking to minimal counterexamples.

They are not four mandatory document stacks. A small slice can hold requirements and scenarios in one file, a few unit tests and one integration test. Evidence grows with risk.

## 2. Evidence matrix

| Technique | Verifies | Where |
|---|---|---|
| Types / compilation | Compatibility, representable states, static contracts | All code |
| Unit / TDD | Examples and function contracts | Core |
| PBT | Properties across many inputs, including boundaries | Core, converters, parsers |
| Integration | SQL, transactions, concurrency, error mapping, adapters | Shell, real infra in containers |
| Acceptance (Gherkin) | Observable business scenarios end to end | Separate project, deployed environment |
| Contract | API/event compatibility | Context boundaries |
| Mutation | Whether tests catch artificial rule changes | Critical core, sampled |
| Review | Semantics, threats, assumptions, forgotten cases | Spec and code |

Line coverage does not measure assertion quality; PBT is not formal proof; mutation score is not a reason to write irrelevant tests.

## 3. Core: TDD without mocks

The core takes values and returns values, so tests build fixtures and assert on results. If you feel the need to mock something in a core test, an effect leaked into the core: move it to the shell and pass the value in.

Assert also that inputs are unchanged after the call (no hidden mutation) and that each rejected state returns its specific failure.

Name or tag tests with the requirement ID they evidence (`REQ-CAN-02 rejects shipped order`).

## 4. Property-based testing

Use for invariants, numeric boundaries, conversions, normalizations, parsers and state transitions. Derive properties from the business rule, not from the implementation (a property that re-implements the function proves nothing).

Useful property shapes:

- **Preservation**: identity/ownership unchanged by a transition.
- **Closure**: every eligible input transitions to the target state; every ineligible one is rejected.
- **No repeat**: applying the transition to its own output fails (distinct from distributed idempotency).
- **Round-trip**: `parse(format(x)) == x`.
- **Conservation**: sums of money across a split equal the original; rounding stays within bounds.
- **Equivalence**: optimized path equals the reference path.

Generators should cover all states, not only the happy ones. Persist seeds/counterexamples as regression tests.

## 5. Shell: integration tests

Exercise the orchestrator with real infrastructure (database in a container, real migrations). They verify what pure tests cannot:

- rejected paths write nothing (assert persisted state after the call);
- conditional writes detect version conflicts: load at version N, change concurrently to N+1, attempt save with N → conflict, state preserved;
- infrastructure failures map to the right external error and never to success;
- not-found and not-authorized give the same external response when the spec requires no leak;
- transactions, constraints and outbox behave as specified.

Prefer real dependencies over mocks here. A fake is acceptable for a third-party service you cannot run locally; keep it at the adapter boundary.

## 6. Acceptance: Gherkin project against a deployed environment

Observable scenarios from the spec are automated as a **black-box acceptance suite**:

- **Separate project** (own build, own dependencies), outside the application's build, sharing no production code. It knows the system only through its public interface (HTTP API, CLI, UI, messages). Because it is separate, it may use any language that has a Gherkin runner; the language skill gives the default.
- **Runs against a deployed environment** (local compose stack, ephemeral preview, staging) addressed by configuration: base URL, credentials and tokens from env vars or secrets, never hardcoded.
- **Gherkin features** mirror the spec's scenarios. Tag each scenario with its requirement ID (`@REQ-CAN-01`) plus suite tags (`@smoke`, `@regression`) and safety tags (`@destructive` for scenarios that must never run against production).
- **Data isolation**: each run creates its own data through public APIs (or a seeding endpoint enabled only in non-production), with a unique run prefix, so runs are repeatable and parallel-safe. Cleanup is best-effort; never depend on pre-existing data.
- **Assertions through the public interface only**: "nothing was persisted" is checked by reading back via the API, not by querying the database.
- **Pipeline position**: post-deploy stage; `@smoke` on every deploy, full regression on schedule or before promotion.

Scenarios that cannot be produced reliably from outside (precise races, injected I/O failures, uncertain commits) stay in integration tests; the traceability table points to them instead.

The spec stays the normative source. Features are evidence of it and must not express conflicting rules. When OpenSpec is used, feature scenarios mirror OpenSpec scenarios and share IDs.

Example feature:

```gherkin
@orders
Feature: Order cancellation

  @REQ-CAN-01 @smoke
  Scenario Outline: Cancel an eligible order
    Given an order in state <state> owned by the authenticated customer
    When the customer requests its cancellation
    Then the operation is confirmed
    And reading the order shows it cancelled

    Examples:
      | state   |
      | pending |
      | paid    |

  @REQ-CAN-02
  Scenario: Cancel a shipped order
    Given a shipped order owned by the authenticated customer
    When the customer requests its cancellation
    Then the operation is rejected with conflict
    And reading the order shows it still shipped

  @REQ-CAN-03
  Scenario: Cancel another customer's order
    Given an order owned by another customer
    When the authenticated customer requests its cancellation
    Then the response is identical to a nonexistent order
```

## 7. When a test fails

When a test fails, fix the code or reconcile the approved contract with the user. Keep assertions, generators and thresholds at least as strict as before; record any genuine exception in the design.
