---
name: flow-first-fcis-typescript
description: TypeScript implementation of Flow-First FCIS (Functional Core, Imperative Shell) using layer > domain organization (domain/, application/, adapters/{inbound,outbound}/, bootstrap/, plus optional root tui/ layer for Ink) across service and CLI projects — branded domain types, @standard-schema/spec boundary decoding, discriminated unions with ts-pattern .exhaustive(), neverthrow Result/ResultAsync and safeTry pipelines, Hono/Fastify, NestJS, Next.js/tRPC and CLI (Commander.js, Ink) shells, concrete-first outbound adapters, Vitest + fast-check unit/property/integration tests, a standalone @cucumber/cucumber Gherkin project, and TypeScript 7 (tsc) / oxlint / oxfmt / dependency-cruiser gates, including multi-package pnpm workspaces. Use whenever writing, scaffolding, refactoring or reviewing TypeScript/Node/Bun code in an FCIS / flow-first project, or when the user asks for TypeScript with functional core and imperative shell, neverthrow, ts-pattern or Standard Schema, even if they only say "em TypeScript" or "em TS".
---

# Flow-First FCIS in TypeScript

This skill is the TypeScript layer over `flow-first-fcis`, which owns the rules, the workflow (detect → contract → model flow → test-first → artifacts → report) and the artifacts (`flow.mmd`, traceability README). Load it first and follow its workflow; this skill tells you how each step looks in TypeScript. For reviews, combine with `fcis-review`; with `openspec/`, with `fcis-openspec`.

Existing project conventions (runtime, package manager, libraries, versions, layout) win over the defaults here. Before adding a dependency, inspect `package.json` and the lockfile and use the installed or current stable version; never guess version numbers from memory.

## Idiom map

| FCIS need | TypeScript |
|---|---|
| Distinct ids / units | Branded primitive (`string & { readonly [OrderIdBrand]: unique symbol }`) + module `parse` / `StandardSchemaV1` |
| Boundary validation | `@standard-schema/spec` (`StandardSchemaV1`) wrapping Zod, Valibot or ArkType into `neverthrow` `Result` |
| States / failures (sum types) | String literal unions for plain states; `Readonly` discriminated unions (`{ readonly kind: "..." }`) when cases carry data (no `domain/exceptions/`) |
| Exhaustiveness | `ts-pattern` `match(value).with(..., ...).exhaustive()` — omit `.otherwise()` on closed unions so new cases fail `tsc` |
| Immutability | `Readonly<T>`, `readonly` properties, `readonly T[]`, spread copies (`{ ...order, status: "cancelled" }`) |
| Expected failures | `neverthrow` `Result<T, E>` in `domain/`; `ResultAsync<T, E>` + `safeTry(async function* () { ... })` with `yield*` in `application/` |
| Absence | Explicit `T \| null` in domain contracts (avoid mixing `undefined` and `null`) |
| Effects | `async` / `Promise` / `ResultAsync` in `application/` and `adapters/` only; `domain/` functions are plain, synchronous functions |
| Time / ids / random / env | Passed in as values (`now: Date`, `id: OrderId`); `Date.now()`, `crypto.randomUUID()`, `Math.random()`, `process.env` live in the shell |

## TypeScript traps the rules care about

- **Types erase at runtime and `readonly` is shallow.** `Readonly<T>` checks only the top level at compile time, and JSON, CLI flags, HTTP responses, files and DB rows arrive untyped. Type every trust boundary as `unknown` and decode through a `StandardSchemaV1` schema; clone external arrays (`[...items]`) when callers retain references.
- **Structural typing leaks unbranded aliases.** `type OrderId = string` accepts a `CustomerId`. Brand identifiers and units that can mix with an unexported `unique symbol` property and build them only through the module's parser.
- **`.otherwise()` silences exhaustiveness.** Ending a `ts-pattern` match over a closed domain union with `.otherwise(...)` hides newly added variants from the compiler. Finish closed-union matches with `.exhaustive()`; reserve `.otherwise()` for open primitives (`number`, raw HTTP status).
- **`StandardSchemaV1.validate` can return a `Promise`.** Even when you expect sync schemas, the spec types `validate` as `Result | Promise<Result>`. In synchronous boundary decoders, check `if (out instanceof Promise) throw new TypeError(...)` so async refinements cannot leak into sync paths.
- **Object literals widen in `err(...)`.** Writing `err({ kind: "not_found" })` without a return type or `as const` widens `kind` to `string` inside generators. Write `err({ kind: "not_found" } as const)` or use typed error constructors so discriminated unions stay narrow.
- **Over-broad `fromPromise` / `try-catch` turns outages into domain values.** Wrapping arbitrary calls in `ResultAsync.fromPromise(p, () => ({ kind: "failed" }))` catches `TypeError`, `ECONNREFUSED` and `AbortError` alike. Let unexpected infrastructure failures reject out of the flow to one central boundary handler; catch only specific errors with domain meaning (e.g. HTTP 404 → `null`, SQL `23505` → `already_exists`) and rethrow the rest.
- **`as`, `!`, `any` and `@ts-ignore` disable guardrails.** Keep type assertions and `_unsafeUnwrap()` confined to test fixtures or proven, commented invariants.
- **Module-level mutable state** (`let cache`, singleton `Map`s, stateful classes) has no place in `domain/`.

## Failure and boundary strategy

- **Trust boundaries** decode `unknown` via `@standard-schema/spec` (`StandardSchemaV1`) into `Result<T, ValidationIssues>`, keeping domain and shell decoupled from whether the project uses Zod, Valibot or ArkType.
- **Domain and flow failures** travel as typed discriminated unions inside `neverthrow`'s `Err<E>` (never thrown exceptions; no `domain/exceptions/`). Compose multi-step flows linearly with `safeTry(async function* () { ... })` and `yield*`, or accumulate independent validation errors with `Result.combineWithAllErrors([...])`. Read [references/boundaries-and-errors.md](references/boundaries-and-errors.md) for the exact helpers.
- **Infrastructure failures** (network outage, DB down, disk full, corrupt stored data) stay unhandled rejections: they propagate out of `safeTry` to one central boundary handler (HTTP `503` error handler, tRPC error formatter, or top-level CLI `catch` setting a non-zero exit code and redacted `stderr`). This guarantees failed writes never report success.

## Reference slice

Core (`src/domain/orders/models/order.ts`, `src/domain/orders/decisions/cancel/cancel-order.decision.ts`):

```typescript
// --- src/domain/orders/models/order.ts ---
import { err, ok, type Result } from "neverthrow";

declare const OrderIdBrand: unique symbol;
export type OrderId = number & { readonly [OrderIdBrand]: typeof OrderIdBrand };

export const OrderId = {
  parse(raw: unknown): Result<OrderId, { readonly kind: "invalid_order_id" }> {
    const n = typeof raw === "string" ? Number(raw) : raw;
    return typeof n === "number" && Number.isSafeInteger(n) && n > 0
      ? ok(n as OrderId)
      : err({ kind: "invalid_order_id" } as const);
  },
};

declare const CustomerIdBrand: unique symbol;
export type CustomerId = string & { readonly [CustomerIdBrand]: typeof CustomerIdBrand };
export const CustomerId = (raw: string): CustomerId => raw as CustomerId; // trusted auth subject

export type OrderStatus = "pending" | "paid" | "shipped" | "cancelled";

export type Order = Readonly<{
  id: OrderId;
  owner: CustomerId;
  status: OrderStatus;
}>;

// --- src/domain/orders/decisions/cancel/cancel-order.decision.ts ---
import { err, ok, type Result } from "neverthrow";
import { match, P } from "ts-pattern";
import type { CustomerId, Order } from "../../models/order.js";

export type CancelRejected =
  | { readonly kind: "already_shipped" }
  | { readonly kind: "already_cancelled" };

export function canCancel(actor: CustomerId, order: Order): boolean {
  return actor === order.owner;
}

export function decideCancellation(order: Order): Result<Order, CancelRejected> {
  return match(order.status)
    .with(P.union("pending", "paid"), () =>
      ok({ ...order, status: "cancelled" as const }),
    )
    .with("shipped", () => err({ kind: "already_shipped" } as const))
    .with("cancelled", () => err({ kind: "already_cancelled" } as const))
    .exhaustive();
}
```

Shell orchestrator (`src/application/orders/flows/cancel/cancel-order.flow.ts`), statements in the exact order of `flow.mmd`:

```typescript
import { err, ok, type ResultAsync, safeTry } from "neverthrow";
import type { OrderStore } from "../../../../adapters/outbound/db/order-store.js";
import {
  canCancel,
  type CancelRejected,
  decideCancellation,
} from "../../../../domain/orders/decisions/cancel/cancel-order.decision.js";
import { type CustomerId, type Order, OrderId } from "../../../../domain/orders/models/order.js";

export type CancelOrderError =
  | { readonly kind: "invalid_input" }
  | { readonly kind: "not_found" }
  | { readonly kind: "rejected"; readonly reason: CancelRejected }
  | { readonly kind: "conflict" };

export function cancelOrderFlow(
  orders: OrderStore,
  actor: CustomerId, // from authentication, never from the request payload
  rawOrderId: unknown,
): ResultAsync<Order, CancelOrderError> {
  return safeTry(async function* () {
    const id = yield* OrderId.parse(rawOrderId).mapErr(
      (): CancelOrderError => ({ kind: "invalid_input" }),
    ); // P

    const loaded = await orders.load(id); // E (infra rejections bubble up)
    if (loaded === null) return err({ kind: "not_found" } as const);

    if (!canCancel(actor, loaded.order)) {
      return err({ kind: "not_found" } as const); // D: no leak
    }

    const cancelled = yield* decideCancellation(loaded.order).mapErr(
      (reason): CancelOrderError => ({ kind: "rejected", reason }),
    ); // P

    const saved = await orders.saveIfVersion(cancelled, loaded.version); // E
    if (!saved) return err({ kind: "conflict" } as const);

    return ok(cancelled);
  });
}
```

External I/O (`src/adapters/outbound/db/order-store.ts`, `src/adapters/outbound/http/orders-gateway.ts`, `src/adapters/outbound/fs/...`) is concrete-first; introduce an interface only for real substitution. Many TypeScript apps have no database at all — apply the same concrete-module shape to HTTP gateways (`fetch`), filesystem stores, subprocess wrappers or SQL query builders (Drizzle, Kysely, `postgres`). See [references/persistence.md](references/persistence.md).

Inbound adapters (`adapters/inbound/{http,trpc,cli}/`) and interactive TUI views (`tui/`) unwrap `await cancelOrderFlow(...)` and map every `CancelOrderError` with `ts-pattern` `.exhaustive()`.

## Project types (`service` vs `cli`) and layout

Organize **layer > domain** (`domain/`, `application/`, `adapters/{inbound,outbound}/`, `bootstrap/`), with an optional root **`tui/`** layer in interactive terminal apps (same dependency access as `adapters/inbound/`). Keep expected failures as discriminated unions in `domain/<domain>/decisions/` (no `domain/exceptions/`). Inside `application/<domain>/`, `flows/<flow>/` is the default (`usecases/` is an accepted alternative).

Detect the project profile from `package.json` and entrypoints:

| Signal | `service` (HTTP / tRPC / NestJS / worker) | `cli` (terminal tool / interactive TUI) |
|---|---|---|
| `package.json` | Server/RPC frameworks (`hono`, `fastify`, `@nestjs/core`, `next`, `@trpc/server`) | `"bin"` field and/or CLI/TUI libs (`commander`, `yargs`, `citty`, `ink`) |
| Entry / presentation | `adapters/inbound/{http,trpc,messaging}/` | `adapters/inbound/cli/` + optional root `tui/` (Ink) |
| Typical outbound I/O | `adapters/outbound/{db,http,messaging}/` | `adapters/outbound/{http,fs,process}/` (SQLite `db/` when needed) |
| Bootstrap | Server startup, auth middleware, graceful shutdown, global `503` handler | `bootstrap/bin.ts` (`#!/usr/bin/env node`), `bootstrap/cli.ts` (`CliIo`, exit code `75`/`1` catch) |
| Standalone E2E | `acceptance/` (or `tests/e2e/`) hitting `ACCEPTANCE_BASE_URL` | `acceptance/` (or `tests/e2e/`) executing `ACCEPTANCE_CLI_BIN` |

### Naming and co-location rules

- **One subdirectory per responsibility**: because TypeScript tests live beside source files, give every decision, flow, inbound adapter and TUI screen/component its own folder so files never mix.
- **Descriptive filenames (`<name>.<role>.ts`)**: avoid generic names (`decision.ts`, `flow.ts`, `view.tsx`, `state.ts`) that collide in fuzzy search, editor tabs and logs. Prefer `cancel-order.decision.ts`, `cancel-order.flow.ts`, `promote-release.view.tsx`, `promote-release.state.ts`.

### Service layout

```text
repo/
├── AGENTS.md
├── package.json
├── tsconfig.json
├── src/
│   ├── domain/                                       # Functional Core (100% pure)
│   │   └── orders/
│   │       ├── models/                               # order.ts (branded IDs, types, StandardSchemaV1)
│   │       └── decisions/                            # subpackage per decision (no domain/exceptions/)
│   │           └── cancel/
│   │               ├── cancel-order.decision.ts      # pure rules, typed failures
│   │               └── cancel-order.decision.test.ts # Vitest unit + fast-check, zero mocks
│   ├── application/                                  # Imperative Shell — use-case orchestrators
│   │   └── orders/
│   │       └── flows/                                # (or usecases/)
│   │           ├── cancel/
│   │           │   ├── cancel-order.flow.ts          # safeTry orchestrator mirroring flow.mmd
│   │           │   ├── cancel-order.flow.int.test.ts # Testcontainers or HTTP edge stub
│   │           │   ├── flow.mmd
│   │           │   └── README.md                     # REQ IDs, links, local decisions
│   │           └── create/
│   ├── adapters/                                     # Imperative Shell — technical boundaries
│   │   ├── inbound/
│   │   │   └── http/                                 # or trpc/, messaging/
│   │   │       └── cancel-order/
│   │   │           ├── cancel-order.http.ts          # (or cancel-order.controller.ts)
│   │   │           └── cancel-order.http.test.ts
│   │   └── outbound/                                 # by technology (concrete-first)
│   │       ├── db/                                   # order-store.ts
│   │       └── http/                                 # orders-gateway.ts
│   └── bootstrap/                                    # server.ts, wiring.ts, config.ts, error-handler.ts
└── acceptance/                                       # standalone package.json (or tests/e2e/), zero imports from ../src
    ├── package.json
    ├── cucumber.mjs
    └── features/orders/cancel-order.feature
```

### CLI / TUI layout

```text
repo/
├── AGENTS.md
├── package.json                                      # "bin": { "shipctl": "./dist/bootstrap/bin.js" }
├── tsconfig.json
├── src/
│   ├── domain/                                       # Functional Core (100% pure)
│   │   └── releases/                                 # small single-domain CLIs may omit <domain>/
│   │       ├── models/                               # release.ts
│   │       └── decisions/
│   │           └── promote/
│   │               ├── promote-release.decision.ts
│   │               └── promote-release.decision.test.ts
│   ├── application/                                  # Imperative Shell — orchestrators
│   │   └── releases/                                 # small single-domain CLIs may omit <domain>/
│   │       └── flows/
│   │           └── promote/
│   │               ├── promote-release.flow.ts       # shared by CLI and TUI
│   │               ├── promote-release.flow.int.test.ts
│   │               ├── flow.mmd
│   │               └── README.md
│   ├── tui/                                          # Optional Ink presentation layer (same access as adapters/inbound/)
│   │   └── promote-release/                          # one directory per screen/component
│   │       ├── promote-release.state.ts              # pure UI reducer (no Ink/React/I/O)
│   │       ├── promote-release.state.test.ts         # Vitest unit, zero Ink setup
│   │       ├── promote-release.view.tsx              # Ink component (useInput, useEffect, useApp)
│   │       └── promote-release.view.test.tsx         # ink-testing-library
│   ├── adapters/
│   │   ├── inbound/
│   │   │   └── cli/
│   │   │       ├── cli-io.ts
│   │   │       └── promote-release/
│   │   │           ├── promote-release.cli.ts        # Commander command, flags, exit codes
│   │   │           └── promote-release.cli.test.ts
│   │   └── outbound/                                 # concrete-first
│   │       ├── http/                                 # registry-gateway.ts
│   │       ├── fs/                                   # session-store.ts, config-store.ts
│   │       └── process/                              # optional subprocess wrappers (git, docker)
│   └── bootstrap/
│       ├── bin.ts                                    # shebang #!/usr/bin/env node
│       └── cli.ts                                    # wiring, CliIo, global error catch
└── acceptance/                                       # standalone package.json (or tests/e2e/), runs ACCEPTANCE_CLI_BIN
    ├── package.json
    ├── cucumber.mjs
    └── features/releases/promote-release.feature
```

Small single-domain CLIs may omit the `<domain>/` segment (`src/domain/models/`, `src/domain/decisions/<flow>/`, `src/application/flows/<flow>/`); the top-level layer boundaries and boundary rules stay identical. Projects with several packages (pnpm workspaces, repositories split into independent projects): read [references/workspace.md](references/workspace.md).

## Tests and gates

| Evidence | TypeScript default | Details |
|---|---|---|
| Unit & Property (core / TUI state) | Vitest `*.test.ts` + `fast-check` (`fc.assert`, `fc.property`), zero mocks | [testing-and-acceptance.md](references/testing-and-acceptance.md) |
| Behavioral / contract specs (optional) | `*.spec.ts` when separated as a dedicated Vitest project (or NestJS default) | [testing-and-acceptance.md](references/testing-and-acceptance.md) |
| Integration (shell) | `*.int.test.ts` with Testcontainers (DB) or local HTTP edge stub / temp fs | [testing-and-acceptance.md](references/testing-and-acceptance.md) |
| Adapter / TUI mapping | Hono `app.request` / Fastify `inject` / Nest testing / Commander `CliIo` / Ink `render` | stack reference |
| E2E Acceptance (Gherkin) | `@cucumber/cucumber` in standalone `acceptance/` (or `tests/e2e/`) against deployed env or built CLI | [testing-and-acceptance.md](references/testing-and-acceptance.md) |
| Static & layer boundary | `tsc --noEmit` (TypeScript 7, strict), oxlint + oxfmt, `dependency-cruiser` (swc parser) layer matrix, coverage 90% lines / 95% `domain/` and `*.state.ts` | [build-and-gates.md](references/build-and-gates.md) |

Start every test name with the requirement ID it evidences (`"REQ-CAN-02 rejects shipped order"`).

## References

| File | Read when |
|---|---|
| [references/boundaries-and-errors.md](references/boundaries-and-errors.md) | Writing `@standard-schema/spec` decoders, branded types, `neverthrow` `safeTry` / `combineWithAllErrors`, or `ts-pattern` matches |
| [references/hono-and-fastify.md](references/hono-and-fastify.md) | The shell is Hono or Fastify: routes in `adapters/inbound/http/`, auth context, global 503 handler, wiring, in-process adapter tests |
| [references/nestjs.md](references/nestjs.md) | The shell is NestJS: controllers without pass-through layers, guards, Standard Schema pipe, exception filter |
| [references/nextjs-and-trpc.md](references/nextjs-and-trpc.md) | The shell is Next.js (Route Handlers, Server Actions) or tRPC procedures |
| [references/cli-commander-and-ink.md](references/cli-commander-and-ink.md) | Building a CLI with Commander.js (`adapters/inbound/cli/`) or an interactive TUI with Ink (`src/tui/`) over shared flows |
| [references/persistence.md](references/persistence.md) | Writing concrete outbound adapters (`adapters/outbound/{http,db,fs,process}/`): `fetch` gateways, filesystem stores, or SQL stores (Drizzle, Kysely, `postgres`, Prisma caveats) |
| [references/testing-and-acceptance.md](references/testing-and-acceptance.md) | Writing Vitest unit/property/integration/spec tests or setting up the standalone Cucumber Gherkin E2E project |
| [references/build-and-gates.md](references/build-and-gates.md) | Configuring strict `tsconfig.json`, oxlint purity guards, oxfmt, `dependency-cruiser` layer matrix, coverage thresholds and CI scripts |
| [references/workspace.md](references/workspace.md) | The repository has several packages or independent pnpm projects: layout per package, package dependency matrix, per-project gates, Task + prek, consumption through a registry |
