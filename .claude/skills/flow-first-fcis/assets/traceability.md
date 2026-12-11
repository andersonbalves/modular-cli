# <Context> / <Use case>

<One-paragraph purpose of the slice in business language.>

- Spec: <link to openspec/specs/<capability>/spec.md, or the requirements section below>
- Flow: [flow.mmd](flow.mmd)
- Acceptance features: <path in the acceptance project>

## Requirements

<!-- Keep only when there is no OpenSpec spec; otherwise link it and list the IDs. -->
- **REQ-XXX-01**: <observable behavior>
- **REQ-XXX-02**: <failure / authorization / concurrency behavior>

## External contract

| Condition | Result |
|---|---|
| Invalid input | <400 / exit 2 / ...> |
| Success | <200 / exit 0 / ...> |

## Traceability

| Requirement | Flow path | Evidence |
|---|---|---|
| REQ-XXX-01 | V → R → U → C → S → O | <test names / feature tags> |
| REQ-XXX-02 | C → E3 | <test names> |

## Local decisions

- <Consistency strategy, e.g. optimistic version on `orders.version`>
- <Exceptions to the architecture rules, with justification>
