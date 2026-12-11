# Next.js and tRPC shells

Keep the `layer > domain` core and shell in `src/domain/`, `src/application/`, and `src/adapters/outbound/`, outside `app/` or router files. Next.js Route Handlers, Server Actions (`app/`) and tRPC procedures (`src/adapters/inbound/trpc/`) are thin inbound adapters calling `src/application/<domain>/flows/<flow>/<flow>.flow.ts` (wired via `src/bootstrap/`).

Import `"server-only"` at the top of server shell modules (`*.flow.ts`, `src/adapters/outbound/**/*.ts`) in Next.js projects so bundlers fail at build time if client code accidentally imports server effects. Core modules under `src/domain/` stay pure and environment-agnostic, so client UIs and server flows can safely share domain types and pure validations when needed.

## Next.js App Router

### Route Handler (`app/api/orders/[id]/cancel/route.ts`)

```typescript
import { NextResponse } from "next/server";
import { match, P } from "ts-pattern";
import { requireAuthenticatedActor } from "@/bootstrap/auth-session";
import { cancelOrder } from "@/bootstrap/orders-wiring";

export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const actor = await requireAuthenticatedActor();
  if (!actor) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await ctx.params;
    const outcome = await cancelOrder(actor, id);

    return outcome.match(
      (order) => NextResponse.json({ id: order.id, status: order.status }, { status: 200 }),
      (error) =>
        match(error)
          .with({ kind: "invalid_input" }, () =>
            NextResponse.json({ error: "invalid_order_id" }, { status: 400 }),
          )
          .with({ kind: "not_found" }, () =>
            NextResponse.json({ error: "order_not_found" }, { status: 404 }),
          )
          .with({ kind: "rejected", reason: { kind: P.select() } }, (code) =>
            NextResponse.json({ error: code }, { status: 409 }),
          )
          .with({ kind: "conflict" }, () =>
            NextResponse.json({ error: "concurrent_update" }, { status: 409 }),
          )
          .exhaustive(),
    );
  } catch (cause) {
    logger.error({ cause }, "Unhandled failure on POST /api/orders/[id]/cancel");
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
```

### Server Actions (`app/orders/[id]/actions.ts`)

Next.js redacts thrown `Error` messages in production builds, making `Result` → plain serializable discriminated union a natural fit for Server Actions (`Result` class instances themselves are not serializable across the RSC wire — unwrap with `.match(...)`):

```typescript
"use server";

import { revalidatePath } from "next/cache";
import type { CancelOrderError } from "@/application/orders/flows/cancel/cancel-order.flow";
import { requireAuthenticatedActor } from "@/bootstrap/auth-session";
import { cancelOrder } from "@/bootstrap/orders-wiring";

export type CancelActionState =
  | { readonly ok: true; readonly orderId: number }
  | { readonly ok: false; readonly error: CancelOrderError | { readonly kind: "unauthorized" } };

export async function cancelOrderAction(rawOrderId: unknown): Promise<CancelActionState> {
  const actor = await requireAuthenticatedActor();
  if (!actor) return { ok: false, error: { kind: "unauthorized" } };

  const outcome = await cancelOrder(actor, rawOrderId);
  return outcome.match(
    (order) => {
      revalidatePath(`/orders/${order.id}`);
      return { ok: true, orderId: order.id };
    },
    (error) => ({ ok: false, error }),
  );
}
```

Notice `revalidatePath` runs **only** inside the `ok` branch, after persistence succeeded. Unhandled infrastructure rejections bubble to the route segment's `error.tsx` boundary.

## tRPC (v11+)

Place tRPC procedure routers under `src/adapters/inbound/trpc/<flow>/<flow>.trpc.ts`. tRPC v11 natively accepts any `@standard-schema/spec` (`StandardSchemaV1`) validator in `.input(schema)`.

```typescript
// src/adapters/inbound/trpc/cancel-order/cancel-order.trpc.ts
import { TRPCError } from "@trpc/server";
import { match, P } from "ts-pattern";
import { protectedProcedure, router } from "../trpc-init.js";
import { CancelOrderInputSchema } from "./cancel-order.schema.js"; // StandardSchemaV1

export const cancelOrderRouter = router({
  cancel: protectedProcedure
    .input(CancelOrderInputSchema)
    .mutation(async ({ ctx, input }) => {
      // ctx.actor comes from authenticated session middleware; ctx.cancelOrder is wired in bootstrap
      const outcome = await ctx.cancelOrder(ctx.actor, input.orderId);

      return outcome.match(
        (order) => ({ id: order.id, status: order.status }),
        (error) =>
          match(error)
            .with({ kind: "invalid_input" }, () => {
              throw new TRPCError({ code: "BAD_REQUEST", message: "invalid_order_id" });
            })
            .with({ kind: "not_found" }, () => {
              throw new TRPCError({ code: "NOT_FOUND", message: "order_not_found" });
            })
            .with({ kind: "rejected", reason: { kind: P.select() } }, (code) => {
              throw new TRPCError({ code: "CONFLICT", message: code });
            })
            .with({ kind: "conflict" }, () => {
              throw new TRPCError({ code: "CONFLICT", message: "concurrent_update" });
            })
            .exhaustive(),
      );
    }),
});
```

Configure `onError` and `errorFormatter` once on `initTRPC` so unhandled rejections (non-`TRPCError` causes) are logged with correlation metadata and exposed to clients as generic `"unavailable"` without stack traces or raw DB/upstream messages.
