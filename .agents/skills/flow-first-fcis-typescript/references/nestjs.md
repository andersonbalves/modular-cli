# NestJS shell

NestJS belongs strictly to the imperative shell (`src/adapters/inbound/http/` and `src/bootstrap/`): controllers, guards, pipes, exception filters and module wiring. Core modules under `src/domain/` carry zero `@Injectable()` decorators and import nothing from `@nestjs/*`.

NestJS projects idiomatically use `*.spec.ts` / `*.int.spec.ts` for co-located tests; keep that convention when already established in the repo.

## Controller and flow wiring (no pass-through layers)

Skip the `Controller → Service → UseCase → Repository` chain. The controller (`src/adapters/inbound/http/<flow>/<flow>.controller.ts`) is the HTTP adapter; it calls the flow (`src/application/<domain>/flows/<flow>/<flow>.flow.ts`) directly, and the flow calls concrete outbound adapters (`src/adapters/outbound/`).

Keep flows framework-free by wiring them in `src/bootstrap/orders.module.ts` via a factory provider (so `adapters/inbound/` never imports `adapters/outbound/` directly):

```typescript
// src/bootstrap/orders.module.ts
import { Module } from "@nestjs/common";
import { CancelOrderController } from "../adapters/inbound/http/cancel-order/cancel-order.controller.js";
import { OrderStore } from "../adapters/outbound/db/order-store.js";
import { cancelOrderFlow } from "../application/orders/flows/cancel/cancel-order.flow.js";
import type { CustomerId } from "../domain/orders/models/order.js";

export const CANCEL_ORDER_FLOW = Symbol("CANCEL_ORDER_FLOW");
export type CancelOrderFn = (
  actor: CustomerId,
  rawOrderId: unknown,
) => ReturnType<typeof cancelOrderFlow>;

@Module({
  controllers: [CancelOrderController],
  providers: [
    OrderStore,
    {
      provide: CANCEL_ORDER_FLOW,
      inject: [OrderStore],
      useFactory: (orders: OrderStore): CancelOrderFn =>
        (actor, rawId) => cancelOrderFlow(orders, actor, rawId),
    },
  ],
})
export class OrdersModule {}
```

## Controller adapter (`src/adapters/inbound/http/cancel-order/cancel-order.controller.ts`)

```typescript
import { Controller, HttpCode, Inject, Param, Post, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express"; // or FastifyReply when using @nestjs/platform-fastify
import { match, P } from "ts-pattern";
import type { CustomerId } from "../../../../domain/orders/models/order.js";
import { CurrentActor, JwtAuthGuard } from "../auth/jwt-auth.guard.js";
import { CANCEL_ORDER_FLOW, type CancelOrderFn } from "./cancel-order.tokens.js";

@Controller("orders")
@UseGuards(JwtAuthGuard)
export class CancelOrderController {
  constructor(@Inject(CANCEL_ORDER_FLOW) private readonly cancelOrder: CancelOrderFn) {}

  @Post(":id/cancel")
  @HttpCode(200)
  async cancel(
    @Param("id") rawId: string,
    @CurrentActor() actor: CustomerId, // extracted from verified request.user
    @Res({ passthrough: true }) res: Response,
  ) {
    const outcome = await this.cancelOrder(actor, rawId);

    return outcome.match(
      (order) => ({ id: order.id, status: order.status }),
      (error) =>
        match(error)
          .with({ kind: "invalid_input" }, () => {
            res.status(400);
            return { error: "invalid_order_id" };
          })
          .with({ kind: "not_found" }, () => {
            res.status(404);
            return { error: "order_not_found" };
          })
          .with({ kind: "rejected", reason: { kind: P.select() } }, (code) => {
            res.status(409);
            return { error: code };
          })
          .with({ kind: "conflict" }, () => {
            res.status(409);
            return { error: "concurrent_update" };
          })
          .exhaustive(),
    );
  }
}
```

Keep injection token types (`cancel-order.tokens.ts`) beside the controller or in `application/` so the controller never imports `bootstrap/`. Domain failures never travel as `NotFoundException` or `ConflictException` thrown from inside the flow or core; map them explicitly in the controller so `tsc` enforces exhaustiveness.

## Reusable `StandardSchemaPipe`

Replace `class-validator` mutable DTO classes with a tiny pipe in `src/adapters/inbound/http/pipes/standard-schema.pipe.ts` backed by `@standard-schema/spec`:

```typescript
import { BadRequestException, type PipeTransform } from "@nestjs/common";
import type { StandardSchemaV1 } from "@standard-schema/spec";
import { decodeAsync } from "../../../../domain/shared/standard-schema.js";

export class StandardSchemaPipe<I, O> implements PipeTransform<unknown, Promise<O>> {
  constructor(private readonly schema: StandardSchemaV1<I, O>) {}

  async transform(value: unknown): Promise<O> {
    const decoded = await decodeAsync(this.schema, value);
    return decoded.match(
      (valid) => valid,
      (issues) => {
        throw new BadRequestException({ error: "validation_failed", issues });
      },
    );
  }
}
```

Note: throwing `BadRequestException` inside a NestJS `PipeTransform` is standard transport-layer adaptation before the flow runs.

## Infrastructure exception filter

Register one global `@Catch()` filter in `src/bootstrap/main.ts` (`app.useGlobalFilters(...)`) so unhandled rejections from outbound adapters log safely and answer `503 { error: "unavailable" }` (preserving Nest `HttpException` instances thrown by auth guards or transport pipes).

## Adapter tests

Use `Test.createTestingModule({ controllers: [CancelOrderController], providers: [...] })` with `supertest` against the in-memory Nest HTTP adapter in `cancel-order.controller.spec.ts`, overriding `JwtAuthGuard` or signing test JWTs, to verify status codes and no-leak 404 responses.
