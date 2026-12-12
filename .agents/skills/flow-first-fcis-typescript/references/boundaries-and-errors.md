# Boundaries, branded types, neverthrow and ts-pattern

## 1. `@standard-schema/spec` at trust boundaries

`@standard-schema/spec` is a zero-runtime, types-only contract (`import type { StandardSchemaV1 } from "@standard-schema/spec"`). Coding boundary decoders against `StandardSchemaV1` lets a project use Zod, Valibot, ArkType — or custom domain parsers — interchangeably without coupling flows or adapters to a vendor API.

Bridge `StandardSchemaV1` into `neverthrow`:

```typescript
import type { StandardSchemaV1 } from "@standard-schema/spec";
import { err, ok, type Result, ResultAsync } from "neverthrow";

export type ValidationIssues = readonly StandardSchemaV1.Issue[];

/** Pure, synchronous boundary decode. Throws if given an async schema. */
export function decodeSync<I, O>(
  schema: StandardSchemaV1<I, O>,
  raw: unknown,
): Result<O, ValidationIssues> {
  const out = schema["~standard"].validate(raw);
  if (out instanceof Promise) {
    throw new TypeError("Async StandardSchema passed to synchronous decodeSync");
  }
  return out.issues ? err(out.issues) : ok(out.value);
}

/** Shell-only async decode when a schema legitimately uses async refinements. */
export function decodeAsync<I, O>(
  schema: StandardSchemaV1<I, O>,
  raw: unknown,
): ResultAsync<O, ValidationIssues> {
  return ResultAsync.fromSafePromise(
    Promise.resolve(schema["~standard"].validate(raw)),
  ).andThen((out) => (out.issues ? err(out.issues) : ok(out.value)));
}
```

Note `ResultAsync.fromSafePromise` in `decodeAsync`: a compliant `StandardSchemaV1` returns `{ issues }` for invalid input rather than rejecting; if `validate` rejects, that is a bug or broken runtime dependency and should propagate rather than masquerade as validation issues.

## 2. Branded domain types implementing `StandardSchemaV1`

Place shared value objects under `src/domain/<domain>/models/`. Make a branded value object both a `neverthrow` parser **and** a `StandardSchemaV1` schema so outer DTO/row schemas (Zod, Valibot, ArkType, or plain composition) can embed it directly:

```typescript
import type { StandardSchemaV1 } from "@standard-schema/spec";
import { err, ok, type Result } from "neverthrow";

declare const EmailBrand: unique symbol;
export type Email = string & { readonly [EmailBrand]: typeof EmailBrand };

export type EmailError =
  | { readonly kind: "email_blank" }
  | { readonly kind: "email_malformed" };

function parseEmail(raw: unknown): Result<Email, EmailError> {
  if (typeof raw !== "string" || raw.trim() === "") {
    return err({ kind: "email_blank" } as const);
  }
  const normalized = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
    ? ok(normalized as Email)
    : err({ kind: "email_malformed" } as const);
}

export const Email = {
  parse: parseEmail,
  "~standard": {
    version: 1,
    vendor: "domain",
    validate(raw: unknown): StandardSchemaV1.Result<Email> {
      return parseEmail(raw).match(
        (value) => ({ value }),
        (e) => ({ issues: [{ message: e.kind }] }),
      );
    },
  },
} satisfies StandardSchemaV1<unknown, Email> & {
  readonly parse: typeof parseEmail;
};
```

Keep the `unique symbol` unexported so code outside this module cannot forge `x as Email` without an explicit type assertion that review and lint catch.

## 3. `neverthrow` composition patterns

### Core (`src/domain/`): synchronous `Result<T, E>`

Core functions are plain synchronous functions returning `Result<T, E>` (no `domain/exceptions/`). Use `safeTry(function* () { ... })` when a pure decision chains several fallible domain steps:

```typescript
import { ok, type Result, safeTry } from "neverthrow";

export function buildLineItem(
  rawQty: unknown,
  unitPriceCents: number,
): Result<LineItem, LineItemError> {
  return safeTry(function* () {
    const qty = yield* Quantity.parse(rawQty);
    const subtotal = yield* Money.multiply(unitPriceCents, qty);
    return ok({ qty, subtotal });
  });
}
```

### Shell (`src/application/` and `src/adapters/outbound/`): `safeTry(async function* () { ... })`

Inside an async `safeTry` block:
- `yield* syncResult` unwraps a `Result<T, E>` or short-circuits with `Err<E>`.
- `yield* asyncResult` unwraps a `ResultAsync<T, E>` (via `[Symbol.asyncIterator]`) or short-circuits with `Err<E>`.
- `await plainPromise` awaits an effect whose expected states are values (`LoadedOrder | null`, `boolean`) while letting unexpected infrastructure rejections reject the returned `ResultAsync`'s underlying `Promise`.

Translating a specific domain-meaningful exception inside `src/adapters/outbound/` without swallowing infrastructure failures:

```typescript
export function insertCustomer(
  db: SqlClient,
  customer: NewCustomer,
): ResultAsync<CustomerId, { readonly kind: "email_taken" }> {
  return safeTry(async function* () {
    try {
      const id = await db.insertCustomerRow(customer);
      return ok(id);
    } catch (cause) {
      if (isPostgresUniqueViolation(cause, "customers_email_key")) {
        return err({ kind: "email_taken" } as const);
      }
      throw cause; // connection drop, timeout, syntax bug -> central 503 / CLI handler
    }
  });
}
```

Avoid `ResultAsync.fromPromise(db.insert(...), () => ({ kind: "email_taken" }))` — `fromPromise` catches *every* rejection, misreporting a dead database as `"email_taken"`.

### Accumulating all validation errors

When forms, batch imports or CLI config files should report every invalid field at once, combine results with `Result.combineWithAllErrors`:

```typescript
import { Result } from "neverthrow";

export function validateSignup(raw: RawSignup): Result<Signup, SignupError[]> {
  return Result.combineWithAllErrors([
    NonEmptyName.parse(raw.name),
    Email.parse(raw.email),
    Age.parse(raw.age),
  ]).map(([name, email, age]) => ({ name, email, age }));
}
```

## 4. Exhaustive matching with `ts-pattern`

Use `match(value)...exhaustive()` whenever branching over domain states, command variants or flow errors:

```typescript
import { match, P } from "ts-pattern";

export function toHttpOutcome(result: Result<Order, CancelOrderError>): HttpOutcome {
  return result.match(
    (order) => ({ status: 200, body: toOrderDto(order) }),
    (error) =>
      match(error)
        .with({ kind: "invalid_input" }, () => ({
          status: 400,
          body: { error: "invalid_order_id" },
        }))
        .with({ kind: "not_found" }, () => ({
          status: 404,
          body: { error: "order_not_found" },
        }))
        .with({ kind: "rejected", reason: { kind: P.select() } }, (reasonKind) => ({
          status: 409,
          body: { error: reasonKind }, // "already_shipped" | "already_cancelled"
        }))
        .with({ kind: "conflict" }, () => ({
          status: 409,
          body: { error: "concurrent_update" },
        }))
        .exhaustive(),
  );
}
```

Useful `ts-pattern` idioms for FCIS:
- `P.union("pending", "paid")` collapses states that share a transition without losing exhaustiveness.
- `P.select()` / `P.select("name")` extracts nested payloads cleanly into the handler.
- Omit `.otherwise()` on closed unions. Adding `{ readonly kind: "rate_limited" }` to `CancelOrderError` immediately fails compilation at `toHttpOutcome` until mapped.
