# External I/O gateways and optional SQL persistence

All outbound I/O lives in `src/adapters/outbound/` organized by technology (`http/`, `db/`, `fs/`, `process/`, `messaging/`). Many TypeScript applications (CLIs, BFFs, API orchestrators, edge services) have **no database** — their shell effects talk to HTTP APIs, filesystems, subprocesses or queues. Whether the backing resource is `fetch`, `node:fs/promises`, `node:child_process` or PostgreSQL, apply the same rules:

1. **Concrete-first**: `application/` calls concrete outbound adapters directly; introduce an interface only when there are multiple implementations or real substitution (no boilerplate `ports/` or `mappers/`).
2. **Untrusted inbound data from external systems**: data coming *back* from the outside world (upstream JSON, disk files, DB rows) is `unknown` — decode it through `@standard-schema/spec` (`StandardSchemaV1`).
3. **Selective error translation**: translate only domain-meaningful statuses/constraints into `Result` / `null` / `boolean`; let unexpected infrastructure failures reject to the central boundary handler so `application/` never catches raw driver exceptions.

## 1. HTTP gateway (`src/adapters/outbound/http/orders-gateway.ts`) — when there is no local DB

```typescript
import type { StandardSchemaV1 } from "@standard-schema/spec";
import { err, ok, type ResultAsync, safeTry } from "neverthrow";
import type { Order, OrderId } from "../../../domain/orders/models/order.js";
import { decodeSync } from "../../../domain/shared/standard-schema.js";

export interface LoadedOrder {
  readonly order: Order;
  readonly etag: string;
}

export function createOrdersGateway(
  baseUrl: string,
  orderSchema: StandardSchemaV1<unknown, Order>,
) {
  return {
    async load(id: OrderId, signal?: AbortSignal): Promise<LoadedOrder | null> {
      const res = await fetch(`${baseUrl}/orders/${id}`, {
        signal: signal ?? AbortSignal.timeout(5_000),
      });
      if (res.status === 404) return null;
      if (!res.ok) {
        throw new Error(`Upstream orders GET failed with HTTP ${res.status}`);
      }
      const raw: unknown = await res.json();
      const parsed = decodeSync(orderSchema, raw);
      if (parsed.isErr()) {
        // Upstream broke its contract -> infrastructure failure, not user validation error
        throw new Error(`Upstream order payload corrupt: ${JSON.stringify(parsed.error)}`);
      }
      return { order: parsed.value, etag: res.headers.get("etag") ?? "" };
    },

    /** Conditional write via If-Match ETag (HTTP equivalent of compare-and-set). */
    saveIfEtag(
      order: Order,
      expectedEtag: string,
    ): ResultAsync<void, { readonly kind: "conflict" }> {
      return safeTry(async function* () {
        const res = await fetch(`${baseUrl}/orders/${order.id}`, {
          method: "PUT",
          headers: { "content-type": "application/json", "if-match": expectedEtag },
          body: JSON.stringify(order),
          signal: AbortSignal.timeout(5_000),
        });
        if (res.status === 412 || res.status === 409) {
          return err({ kind: "conflict" } as const);
        }
        if (!res.ok) {
          throw new Error(`Upstream orders PUT failed with HTTP ${res.status}`);
        }
        return ok(undefined);
      });
    },
  };
}
```

## 2. Filesystem and subprocess adapters (common in CLIs)

- **`src/adapters/outbound/fs/`** (e.g. `session-store.ts`, `config-store.ts`): handle `ENOENT` explicitly as `null` (missing file), decode JSON/YAML contents through `StandardSchemaV1`, and let permission/disk errors (`EACCES`, `ENOSPC`) reject to `bootstrap/cli.ts`.
- **`src/adapters/outbound/process/`** (e.g. `git-runner.ts`): wrap `node:child_process.execFile` (never shell-interpolated `exec` with untrusted args) and translate expected non-zero exit codes into typed outcomes while letting spawn/timeout failures reject.

## 3. SQL persistence (`src/adapters/outbound/db/order-store.ts`)

Prefer **Drizzle ORM**, **Kysely** or parameterized SQL (`postgres` / `pg`) over active-record ORMs: queries, locks and compare-and-set row counts stay explicit and free of dirty-checking magic.

### Concrete store with Drizzle

```typescript
import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  CustomerId,
  type Order,
  OrderId,
  type OrderStatus,
} from "../../../domain/orders/models/order.js";
import { ordersTable } from "./schema.js";

export interface LoadedOrder {
  readonly order: Order;
  readonly version: number;
}

const VALID_STATUSES = new Set<string>(["pending", "paid", "shipped", "cancelled"]);

function rehydrateRow(row: typeof ordersTable.$inferSelect): LoadedOrder {
  const id = OrderId.parse(row.id);
  if (id.isErr() || !VALID_STATUSES.has(row.status)) {
    throw new Error(`Corrupt order row id=${String(row.id)}`);
  }
  return {
    order: {
      id: id.value,
      owner: CustomerId(row.owner),
      status: row.status as OrderStatus,
    },
    version: row.version,
  };
}

export class OrderStore {
  constructor(private readonly db: NodePgDatabase) {}

  async load(id: OrderId): Promise<LoadedOrder | null> {
    const [row] = await this.db
      .select()
      .from(ordersTable)
      .where(eq(ordersTable.id, id))
      .limit(1);
    return row ? rehydrateRow(row) : null;
  }

  /** Compare-and-set: returns true iff exactly one row matched expectedVersion. */
  async saveIfVersion(order: Order, expectedVersion: number): Promise<boolean> {
    const result = await this.db
      .update(ordersTable)
      .set({
        status: order.status,
        version: sql`${ordersTable.version} + 1`,
      })
      .where(
        and(
          eq(ordersTable.id, order.id),
          eq(ordersTable.version, expectedVersion),
        ),
      );
    return (result.rowCount ?? 0) === 1;
  }
}
```

With **Kysely**, inspect `Number(result.numUpdatedRows) === 1`. With **`postgres` (`postgres.js`)**, inspect `rows.count === 1`.

### Transactions

- When a flow spans multiple SQL writes (e.g. aggregate update + outbox insert), open the transaction visibly in the flow (`await db.transaction(async (tx) => { ... })`) and pass `tx` to the store functions (`DbOrTx`).
- Never hold a DB transaction open across external `fetch` or queue calls; write an outbox row inside the transaction and publish after commit.

### Prisma and TypeORM caveats

- **Prisma**: `prisma.order.update({ where: { id, version } })` throws `PrismaClientKnownRequestError` (`P2025`) when zero rows match, mixing "not found" and "version mismatch" with exceptions. Prefer `updateMany({ where: { id, version }, data: { status, version: { increment: 1 } } })` and check `result.count === 1`.
- **TypeORM**: entity classes are mutable and decorator-coupled. Confine TypeORM entities to `src/adapters/outbound/db/`, map to `Readonly` domain types on load, use explicit `createQueryBuilder().update()...where("id = :id AND version = :version")` checking `affected === 1`, and never import entities into `src/domain/`.
