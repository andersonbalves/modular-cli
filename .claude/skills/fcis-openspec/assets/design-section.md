## Flow-First FCIS design

### Pipeline

```mermaid
flowchart TD
    A["Authenticated input"] --> V["P: validate input"]
    V -->|Invalid| E1["F: 400"]
    V -->|Valid| R["E: load state"]
    R -->|Absent| E2["F: 404"]
    R --> C["P: decide"]
    C -->|Rule violated| E3["F: 409"]
    C -->|New state| S["E: persist"]
    S -->|I/O failure| E5["F: 503"]
    S -->|Committed| O["P: map response"]
```

Legend: P pure, D decision, E effect, F failure. This becomes `application/<domain>/flows/<flow>/flow.mmd` on apply.

### Data and types

| Type | Kind | Invariant |
|---|---|---|
| `OrderId` | validated id | > 0 |
| `OrderStatus` | sum type | Pending, Paid, Shipped, Cancelled |

State transitions: <from → to, condition>

### Core (pure)

| Function | Signature | Requirements |
|---|---|---|
| `cancelOrder` | `Order -> Cancelled | CancelError` | REQ-CAN-01, REQ-CAN-02 |

### Shell (effects)

| Step | Effect | Failure mapping |
|---|---|---|
| load | DB read with version | absent → 404, I/O → 503 |
| save | conditional update on version | 0 rows → 409, I/O → 503 |

### Failure contract

| Condition | External result |
|---|---|
| Invalid input | 400 |

### Consistency

- Transaction boundary: <...>
- Concurrency: <optimistic version / lock / constraint>
- Idempotency / outbox / retries: <... or n/a with reason>

### Test strategy

| Requirement | Unit | Property | Integration | Acceptance tag |
|---|---|---|---|---|
| REQ-CAN-01 | eligible → cancelled | identity preserved | — | @REQ-CAN-01 |

### Exceptions to architecture rules

<none / rule + justification>
