# Testing and acceptance in TypeScript

Contents: 1. Test file conventions · 2. Fixtures · 3. Unit tests (Vitest) · 4. Property-based tests (`fast-check`) · 5. Integration tests (HTTP edge / Testcontainers / fs) · 6. Standalone Cucumber Gherkin E2E project

Vitest is the default runner for unit, property and integration tests. If the repository already standardizes on `node:test`, Bun test or Jest, keep the existing runner and pair it with `fast-check`.

## 1. Test file conventions

Co-locate tests inside each responsibility's subdirectory (`src/domain/<domain>/decisions/<flow>/`, `src/application/<domain>/flows/<flow>/`, `src/adapters/inbound/.../<flow>/`, `src/tui/<screen>/`):

- **`*.test.ts` / `*.test.tsx`**: fast, deterministic unit and property tests (core decisions, pure TUI state reducers, in-memory adapter/view mapping). Run under `vitest run --project unit` (sub-second).
- **`*.int.test.ts`**: integration tests touching real infrastructure (Testcontainers DB, ephemeral HTTP edge server, temp filesystem). Run under `vitest run --project integration`.
- **`*.spec.ts` (optional / NestJS convention)**: keep `*.spec.ts` / `*.int.spec.ts` when a repository already uses it (e.g. NestJS), or when the team explicitly separates behavioral/contract specs from unit tests in `vitest.config.ts`. Avoid mixing `.test.ts` and `.spec.ts` in the same Vitest project without an explicit split.

## 2. Fixtures

Keep one small builder per aggregate in test files. `_unsafeUnwrap()` is fine in fixtures where inputs are known constants:

```typescript
import { CustomerId, type Order, OrderId, type OrderStatus } from "../../models/order.js";

export function anOrder(overrides: {
  id?: number;
  owner?: string;
  status?: OrderStatus;
} = {}): Order {
  return Object.freeze({
    id: OrderId.parse(overrides.id ?? 10)._unsafeUnwrap(),
    owner: CustomerId(overrides.owner ?? "alice"),
    status: overrides.status ?? "pending",
  });
}
```

Wrapping fixtures in `Object.freeze` catches accidental in-place mutations at runtime during tests.

## 3. Unit tests (core, zero mocks)

If a core test in `src/domain/` needs `vi.mock` or `vi.spyOn`, an effect leaked into the core — move it to `application/` or `adapters/outbound/` and pass the value as a parameter.

```typescript
// src/domain/orders/decisions/cancel/cancel-order.decision.test.ts
import { describe, expect, it } from "vitest";
import { decideCancellation } from "./cancel-order.decision.js";
import { anOrder } from "./order.fixtures.js";

describe("decideCancellation", () => {
  it("REQ-CAN-02 rejects shipped order without mutating input", () => {
    const order = anOrder({ status: "shipped" });
    const result = decideCancellation(order);

    expect(result.isErr() && result.error).toEqual({ kind: "already_shipped" });
    expect(order.status).toBe("shipped");
  });

  it("REQ-CAN-01 transitions paid order to cancelled", () => {
    const order = anOrder({ status: "paid" });
    const result = decideCancellation(order);

    expect(result.isOk() && result.value.status).toBe("cancelled");
    expect(order.status).toBe("paid");
  });
});
```

## 4. Property-based tests (`fast-check`)

Build reusable `fc.Arbitrary` generators for domain types and assert invariants derived from business rules (preservation, closure, no-repeat, schema round-trips, conservation):

```typescript
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { CustomerId, type Order, OrderId, type OrderStatus } from "../../models/order.js";
import { decideCancellation } from "./cancel-order.decision.js";

const orderIdArb = fc.integer({ min: 1, max: Number.MAX_SAFE_INTEGER }).map((n) =>
  OrderId.parse(n)._unsafeUnwrap(),
);
const customerIdArb = fc.string({ minLength: 1, maxLength: 32 }).map(CustomerId);
const eligibleStatusArb = fc.constantFrom<OrderStatus>("pending", "paid");
const ineligibleStatusArb = fc.constantFrom<OrderStatus>("shipped", "cancelled");

describe("decideCancellation properties", () => {
  it("REQ-CAN-01 preserves identity/owner and cannot transition twice", () => {
    fc.assert(
      fc.property(orderIdArb, customerIdArb, eligibleStatusArb, (id, owner, status) => {
        const original: Order = Object.freeze({ id, owner, status });
        const first = decideCancellation(original);
        expect(first.isOk()).toBe(true);
        const cancelled = first._unsafeUnwrap();

        expect(cancelled.id).toBe(original.id);
        expect(cancelled.owner).toBe(original.owner);
        expect(cancelled.status).toBe("cancelled");

        const second = decideCancellation(cancelled);
        expect(second.isErr() && second.error).toEqual({ kind: "already_cancelled" });
      }),
    );
  });

  it("REQ-CAN-02 rejects every ineligible state", () => {
    fc.assert(
      fc.property(orderIdArb, customerIdArb, ineligibleStatusArb, (id, owner, status) => {
        const result = decideCancellation({ id, owner, status });
        expect(result.isErr()).toBe(true);
      }),
    );
  });
});
```

When `fast-check` finds a failure, copy the reported `{ seed, path }` into a dedicated regression unit test and fix the code.

## 5. Integration tests (shell)

Place flow integration tests in `src/application/<domain>/flows/<flow>/<flow>.flow.int.test.ts`. Test the real flow + real outbound adapter without mocking internal modules:

- **HTTP-gateway flows (no DB):** run against `msw/node` (`setupServer`) or an ephemeral `node:http` server on port `0` to verify status translation, `If-Match` / conflict handling, corrupt upstream payload rejection, and timeouts.
- **Filesystem / CLI flows:** run against a per-test temp directory (`fs.mkdtemp(path.join(os.tmpdir(), ...))`) cleaned up in `afterEach`.
- **SQL-backed flows:** start one `@testcontainers/postgresql` container per suite (`beforeAll`), run the real migrations, and verify:
  1. **Rejected paths write nothing** (row status and `version` unchanged after `already_shipped`).
  2. **Stale version fails compare-and-set** (`load` at version 2 → concurrent update to `shipped` v3 → `saveIfVersion(..., 2)` returns `false`, row stays `shipped` v3).
  3. **No-leak authorization** (`bob`'s order ID and a nonexistent order ID both return `{ kind: "not_found" }` to `alice`).
  4. **Infrastructure outage propagates** (closed pool / unreachable upstream rejects the returned `ResultAsync`'s promise rather than returning `ok` or a domain `err`).

## 6. Standalone Cucumber Gherkin E2E project (`acceptance/` or `tests/e2e/`)

The E2E acceptance suite is a **separate standalone package** (`acceptance/package.json` — or `tests/e2e/package.json` when the repo prefers that path — excluded from workspace code sharing) that exercises the deployed HTTP service (`ACCEPTANCE_BASE_URL`) via `fetch` or the compiled CLI binary (`ACCEPTANCE_CLI_BIN`) via `node:child_process.execFile`.

### Layout

```text
acceptance/                   # (or tests/e2e/ as a standalone package)
├── package.json              # private, standalone: @cucumber/cucumber, tsx
├── tsconfig.json             # no paths pointing to ../src
├── cucumber.mjs
├── features/
│   └── orders/cancel-order.feature
└── steps/
    ├── env.ts                # ACCEPTANCE_BASE_URL / ACCEPTANCE_CLI_BIN, ACCEPTANCE_ENV, runId
    ├── world.ts              # CustomWorld (per-scenario isolated state + API/CLI driver)
    ├── hooks.ts              # @Before({ tags: "@destructive" }) refuses production
    └── cancel-order.steps.ts
```

### Configuration and safety (`acceptance/cucumber.mjs`, `steps/hooks.ts`)

```javascript
// acceptance/cucumber.mjs
export default {
  paths: ["features/**/*.feature"],
  import: ["steps/**/*.ts"],
  format: ["progress-bar", "html:reports/cucumber.html", "junit:reports/cucumber.xml"],
  tags: process.env.ACCEPTANCE_TAGS ?? "not @destructive",
};
```

```typescript
// acceptance/steps/hooks.ts
import { Before } from "@cucumber/cucumber";
import { Env } from "./env.js";

Before({ tags: "@destructive" }, () => {
  if (Env.name === "production") {
    throw new Error("@destructive scenarios are forbidden against production");
  }
});
```

Run with `NODE_OPTIONS="--import tsx" npx cucumber-js` (or Bun). Tag every scenario with its requirement ID (`@REQ-CAN-01`, `@smoke`), isolate test data using `Env.runId`, and assert strictly through public HTTP responses or CLI `stdout`/`stderr`/exit code — never by importing app internals or querying the DB directly.
