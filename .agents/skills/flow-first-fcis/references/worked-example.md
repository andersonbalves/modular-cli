# Worked example: cancel order

A complete reference slice in language-neutral form, organized in `layer > domain` (`domain/orders/models/`, `domain/orders/decisions/cancel/`, `application/orders/flows/cancel/`, `adapters/inbound/http/`, `adapters/outbound/db/`). Language skills show the same slice idiomatically.

## Behavioral contract

- **REQ-CAN-01**: the authenticated owner can cancel a pending or paid order. New state is cancelled; id, ownership and unrelated fields are unchanged. (No refund in this example.)
- **REQ-CAN-02**: shipped or cancelled orders cannot be cancelled; the operation is rejected and nothing is written.
- **REQ-CAN-03**: an unauthorized actor cannot cancel others' orders nor learn their state; nonexistent and inaccessible orders get the same external response.
- **REQ-CAN-04**: if the order changes between read and write, the write must not overwrite the concurrent state; a conflict results.
- **REQ-CAN-05**: a persistence failure never yields a success response or event confirmation. The retry / uncertain-commit policy must be defined before production.

| Condition | HTTP |
|---|---|
| Invalid input | 400 |
| Not authenticated | 401 (adapter) |
| Absent or inaccessible | 404 |
| Incompatible state or version changed | 409 |
| Cancelled | 200 |
| Infrastructure unavailable | 503 |

## flow.mmd

```mermaid
flowchart TD
    A["Authenticated input"] --> V["P: validate order id"]
    V -->|Invalid| E1["F: 400"]
    V -->|Valid| R["E: load order and version"]
    R -->|Absent| E2["F: 404"]
    R -->|I/O failure| E5["F: 503"]
    R --> U{"D: actor authorized?"}
    U -->|No| E2
    U -->|Yes| C["P: decide cancellation"]
    C -->|Incompatible state| E3["F: 409"]
    C -->|New state| S["E: save if version unchanged"]
    S -->|Conflict| E3
    S -->|I/O failure| E5
    S -->|Commit confirmed| O["P: map response"]
    O --> OK["200: cancelled"]
    classDef pure fill:#dff4e7,stroke:#357249,color:#15351f
    classDef effect fill:#dceafb,stroke:#315d93,color:#19304d
    classDef fail fill:#fbe5e5,stroke:#a34545,color:#4c1717
    class V,U,C,O pure
    class R,S effect
    class E1,E2,E3,E5 fail
```

## Core (pseudocode)

```text
type OrderId      = validated positive integer   # constructor rejects 0
type CustomerId   = opaque id
enum OrderStatus  = Pending | Paid | Shipped | Cancelled
record Order      = { id: OrderId, owner: CustomerId, status: OrderStatus }
enum CancelError  = AlreadyShipped | AlreadyCancelled

can_cancel(actor, order) = actor == order.owner

cancel_order(order) = match order.status      # exhaustive
    Pending | Paid -> Ok(order with status = Cancelled)
    Shipped        -> Err(AlreadyShipped)
    Cancelled      -> Err(AlreadyCancelled)
```

Construction and rehydration functions control how an `Order` is created, so no module can fabricate an inconsistent one.

## Shell (pseudocode)

```text
enum AppError = InvalidInput | NotFound | InvalidState(CancelError) | ConcurrentUpdate | Infrastructure

cancel_handler(db, actor /* from auth */, request) -> Result<CancelResponse, AppError>:
    id = OrderId.parse(request.order_id)            else InvalidInput
    (order, version) = load_order(db, id)           I/O error -> Infrastructure; absent -> NotFound
    if not can_cancel(actor, order): return NotFound
    updated = cancel_order(order)                   else InvalidState
    saved = save_if_version(db, updated, version)   I/O error -> Infrastructure
    if not saved: return ConcurrentUpdate
    return map_response(updated)
```

`save_if_version` atomically performs the equivalent of:

```sql
UPDATE orders
SET status = 'cancelled', version = version + 1
WHERE id = :id AND version = :expected_version;
```

Success requires exactly one affected row (and commit confirmation with explicit transactions). Every relevant change to state or ownership participates in the same version control. The transport adapter maps `AppError` to HTTP status and logs internal errors without sensitive data.

## Tests

- Unit (core): shipped → `AlreadyShipped` and input unchanged; paid → cancelled and input unchanged; cancelled → `AlreadyCancelled`.
- Property (core): for any id, owner and eligible status, the result keeps id and owner, is cancelled, and a second cancel fails with `AlreadyCancelled`; for every ineligible status, rejection.
- Integration (shell, real DB): rejected paths write nothing; concurrent update to shipped at version 3 makes save with version 2 return conflict and state stays shipped; DB down → 503, never 200; other customer's order → same response as nonexistent.
- Acceptance (separate project, deployed env): scenarios tagged `@REQ-CAN-01..03`.

## Traceability

| Requirement | Flow path | Evidence |
|---|---|---|
| REQ-CAN-01 | V → R → U → C → S → O | Eligible-order scenario; identity property |
| REQ-CAN-02 | C → E3 | Unit shipped/cancelled; acceptance rejection |
| REQ-CAN-03 | U → E2 | Acceptance other-customer; integration access test |
| REQ-CAN-04 | S → E3 | Integration concurrency test |
| REQ-CAN-05 | S → E5 | Integration failure test |
