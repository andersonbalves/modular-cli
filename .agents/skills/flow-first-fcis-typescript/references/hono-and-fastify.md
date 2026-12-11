# Hono and Fastify shells

Hono and Fastify live strictly in `src/adapters/inbound/http/` and `src/bootstrap/`: routing, authentication middleware, decoding untrusted request data, calling the flow in `src/application/<domain>/flows/<flow>/`, and mapping outcomes exhaustively. `domain/` and `application/` never import `hono` or `fastify`.

Give each route adapter its own subdirectory under `src/adapters/inbound/http/<flow>/` with descriptive filenames (`<flow>.http.ts`, `<flow>.http.test.ts`). Wire outbound adapters into flows in `src/bootstrap/` so `adapters/inbound/http/` never imports `adapters/outbound/` directly.

## Hono

### Route adapter (`src/adapters/inbound/http/cancel-order/cancel-order.http.ts`)

Extract `actor` from authenticated context variables (`c.get("actor")`), never from the JSON body or client-controlled headers:

```typescript
import { Hono } from "hono";
import type { ResultAsync } from "neverthrow";
import { match, P } from "ts-pattern";
import type { CancelOrderError } from "../../../../application/orders/flows/cancel/cancel-order.flow.js";
import type { CustomerId, Order } from "../../../../domain/orders/models/order.js";

type AuthEnv = { Variables: { actor: CustomerId } };
export type CancelOrderFn = (
  actor: CustomerId,
  rawOrderId: unknown,
) => ResultAsync<Order, CancelOrderError>;

export function cancelOrderRoutes(cancelOrder: CancelOrderFn): Hono<AuthEnv> {
  return new Hono<AuthEnv>().post("/orders/:id/cancel", async (c) => {
    const actor = c.get("actor");
    const outcome = await cancelOrder(actor, c.req.param("id"));

    return outcome.match(
      (order) => c.json({ id: order.id, status: order.status }, 200),
      (error) =>
        match(error)
          .with({ kind: "invalid_input" }, () =>
            c.json({ error: "invalid_order_id" }, 400),
          )
          .with({ kind: "not_found" }, () =>
            c.json({ error: "order_not_found" }, 404),
          )
          .with({ kind: "rejected", reason: { kind: P.select() } }, (code) =>
            c.json({ error: code }, 409),
          )
          .with({ kind: "conflict" }, () =>
            c.json({ error: "concurrent_update" }, 409),
          )
          .exhaustive(),
    );
  });
}
```

When validating structured JSON bodies at the route layer, use `@hono/standard-validator` (`sValidator("json", schema, (result, c) => ...)`), which natively accepts any `@standard-schema/spec` schema, or read `await c.req.json().catch(() => undefined)` as `unknown` and pass it into `decodeSync` inside the flow.

### Global infrastructure error handler (`src/bootstrap/server.ts`)

Unhandled rejections escaping `cancelOrderFlow` land here:

```typescript
app.onError((err, c) => {
  logger.error({ path: c.req.path, requestId: c.get("requestId"), err }, "Unhandled failure");
  return c.json({ error: "unavailable" }, 503);
});
```

Log request path, correlation ID and error cause — never request bodies, tokens or PII. Split `503` (transient dependency/DB/network errors) from `500` (programmer bugs) if the project distinguishes them.

### Adapter tests (`src/adapters/inbound/http/cancel-order/cancel-order.http.test.ts`)

Hono runs in-memory via `app.request` with zero open ports:

```typescript
it("REQ-CAN-03 other customer's order answers 404 like a missing one", async () => {
  const app = buildTestApp({ orders: realOrFakeStore });
  const res = await app.request(`/orders/${bobsOrderId}/cancel`, {
    method: "POST",
    headers: { authorization: `Bearer ${tokenFor("alice")}` },
  });
  expect(res.status).toBe(404);
});
```

## Fastify

### Route plugin (`src/adapters/inbound/http/cancel-order/cancel-order.http.ts`)

```typescript
import type { FastifyPluginAsync } from "fastify";
import type { ResultAsync } from "neverthrow";
import { match, P } from "ts-pattern";
import type { CancelOrderError } from "../../../../application/orders/flows/cancel/cancel-order.flow.js";
import type { CustomerId, Order } from "../../../../domain/orders/models/order.js";

export type CancelOrderFn = (
  actor: CustomerId,
  rawOrderId: unknown,
) => ResultAsync<Order, CancelOrderError>;

export const cancelOrderPlugin =
  (cancelOrder: CancelOrderFn): FastifyPluginAsync =>
  async (fastify) => {
    fastify.post<{ Params: { id: string } }>(
      "/orders/:id/cancel",
      { preHandler: [fastify.authenticate] },
      async (request, reply) => {
        const actor = request.actor; // populated by authenticate hook
        const outcome = await cancelOrder(actor, request.params.id);

        return outcome.match(
          (order) => reply.code(200).send({ id: order.id, status: order.status }),
          (error) =>
            match(error)
              .with({ kind: "invalid_input" }, () =>
                reply.code(400).send({ error: "invalid_order_id" }),
              )
              .with({ kind: "not_found" }, () =>
                reply.code(404).send({ error: "order_not_found" }),
              )
              .with({ kind: "rejected", reason: { kind: P.select() } }, (code) =>
                reply.code(409).send({ error: code }),
              )
              .with({ kind: "conflict" }, () =>
                reply.code(409).send({ error: "concurrent_update" }),
              )
              .exhaustive(),
        );
      },
    );
  };
```

### Global error handler and wiring

Register `fastify.setErrorHandler` once in `src/bootstrap/server.ts` to log safely and return `503 { error: "unavailable" }`. Plain function/parameter wiring in `src/bootstrap/` is enough; skip DI containers. Test status mapping in-memory with `await fastify.inject({ method: "POST", url: ... })`.
