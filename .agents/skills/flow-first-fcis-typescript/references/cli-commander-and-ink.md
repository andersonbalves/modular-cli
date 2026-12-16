# CLI and TUI shells: Commander.js and Ink

A CLI command (`src/adapters/inbound/cli/`) or interactive Ink screen (`src/tui/`) is an entry/presentation boundary, just like an HTTP route. When a capability runs in both non-interactive mode (`mycli orders cancel 42 --json`) and interactive TUI mode (or HTTP), all of them call the same `src/application/<domain>/flows/<flow>/<flow>.flow.ts` orchestrator and pure `src/domain/` core.

In small single-domain CLIs, `<domain>/` may be omitted under `domain/` and `application/` (`src/domain/models/`, `src/domain/decisions/<flow>/`, `src/application/flows/<flow>/`).

Never call `process.exit()`, `console.log()` or `process.env` inside `domain/`, `application/` or `tui/**/*.state.ts`. Pass a `CliIo` writer/exit-code adapter or let the CLI/TUI boundary render `Result` outcomes and set `process.exitCode`.

## Commander.js (non-interactive CLI)

Give each command its own subdirectory under `src/adapters/inbound/cli/` and use descriptive filenames (`<command>.cli.ts`, `<command>.cli.test.ts`).

### Command adapter (`src/adapters/inbound/cli/cancel-order/cancel-order.cli.ts`)

```typescript
import { Command } from "commander";
import { match, P } from "ts-pattern";
import type { Order } from "../../../../domain/orders/models/order.js";
import type { CancelOrderError } from "../../../../application/orders/flows/cancel/cancel-order.flow.js";
import type { ResultAsync } from "neverthrow";
import type { CustomerId } from "../../../../domain/orders/models/order.js";
import type { CliIo } from "../cli-io.js";

export type CancelOrderFn = (
  actor: CustomerId,
  rawOrderId: unknown,
) => ResultAsync<Order, CancelOrderError>;

export type LoadActorFn = () => Promise<CustomerId | null>;

export function registerCancelOrderCommand(
  parent: Command,
  deps: { cancelOrder: CancelOrderFn; loadActor: LoadActorFn; io: CliIo },
): void {
  parent
    .command("cancel")
    .description("Cancel an eligible order")
    .argument("<order-id>", "Order identifier")
    .option("--json", "Format output as JSON", false)
    .action(async (rawOrderId: string, opts: { json: boolean }) => {
      const actor = await deps.loadActor();
      if (!actor) {
        writeError(deps.io, opts.json, "unauthorized", 4);
        return;
      }

      const outcome = await deps.cancelOrder(actor, rawOrderId);
      outcome.match(
        (order) => {
          const text = opts.json
            ? JSON.stringify({ id: order.id, status: order.status })
            : `Order ${order.id} cancelled.`;
          deps.io.stdout.write(`${text}\n`);
        },
        (error) => {
          const { message, exitCode } = formatCancelError(error);
          writeError(deps.io, opts.json, message, exitCode);
        },
      );
    });
}

function formatCancelError(error: CancelOrderError): { message: string; exitCode: number } {
  return match(error)
    .with({ kind: "invalid_input" }, () => ({ message: "invalid_order_id", exitCode: 2 }))
    .with({ kind: "not_found" }, () => ({ message: "order_not_found", exitCode: 3 }))
    .with({ kind: "rejected", reason: { kind: P.select() } }, (code) => ({
      message: code,
      exitCode: 5,
    }))
    .with({ kind: "conflict" }, () => ({ message: "concurrent_update", exitCode: 5 }))
    .exhaustive();
}

function writeError(io: CliIo, json: boolean, code: string, exitCode: number): void {
  const line = json ? JSON.stringify({ error: code }) : `Error: ${code}`;
  io.stderr.write(`${line}\n`);
  io.setExitCode(exitCode);
}
```

Note how `registerCancelOrderCommand` accepts `cancelOrder` and `loadActor` wired in `src/bootstrap/cli.ts`, so `src/adapters/inbound/cli/` never imports `src/adapters/outbound/` directly.

Injecting `CliIo` (defined in `src/adapters/inbound/cli/cli-io.ts` and defaulted to `{ stdout: process.stdout, stderr: process.stderr, setExitCode: (c) => { process.exitCode = c; } }` in `src/bootstrap/cli.ts`) lets adapter tests verify stdout, stderr and exit codes in-memory with `program.exitOverride()` and `program.parseAsync(["cancel", "42"], { from: "user" })`.

### Top-level infrastructure error boundary (`src/bootstrap/cli.ts` & `src/bootstrap/bin.ts`)

```typescript
// src/bootstrap/cli.ts
export async function runCli(argv: readonly string[]): Promise<void> {
  const program = buildProgram(); // wires outbound adapters -> flows -> inbound CLI / TUI
  await program.parseAsync([...argv]).catch((cause: unknown) => {
    logger.debug({ cause }, "Unhandled CLI infrastructure failure");
    process.stderr.write("Error: service temporarily unavailable\n");
    process.exitCode = 75; // EX_TEMPFAIL (or 1 per project convention)
  });
}

// src/bootstrap/bin.ts
#!/usr/bin/env node
import { runCli } from "./cli.js";
void runCli(process.argv);
```

## Lazy loading in two stages

Boot cost must not grow with the number of commands or plugins. Split what a command *declares* from what it *runs*:

1. **Stage 1, data only.** Build the command tree and `--help` from static descriptions (path, summary, args, options). A plugin host reads them from a cache of manifest data, rebuilt per package when its version or integrity changes; it imports no handler, view, `react` or `ink`.
2. **Stage 2, on selection.** Only the chosen command runs `await import(...)`: first its manifest module, then `resolveMode(input, env)`, then **one** loader: `loadHeadless()` or `loadTui()`.

```typescript
defineCommand({
  path: ["list", "skill"],
  summary: "Lista as skills disponíveis",
  resolveMode: tuiWhenFlag("interactive"), // pure; never returns "tui" without an interactive TTY
  loadHeadless: async () => (await import("./adapters/inbound/handlers.js")).listSkillHandler,
  loadTui: () => import("./tui/SkillsView.js"),
});
```

A top-level `import` of a handler, view or `ink` in a manifest or in `bootstrap/cli.ts` defeats stage 2. Test it: importing the manifest calls no loader.

## One React and one Ink per process

Two copies of `react` or `ink` break hooks ("Invalid hook call") and context (theme, keymap).

- Plugin and shared UI packages declare `react` and `ink` in `peerDependencies` (plus `devDependencies` for tests), never in `dependencies`, and never bundle them.
- A host that loads plugins from their own `node_modules` redirects the shared specifiers (`react`, `ink`, the SDK, the component library, including subpaths) to its own copies with `module.registerHooks` from `node:module`, installed once before the first plugin import.

## Ink (interactive terminal UIs in `src/tui/`)

In an interactive Ink app, `src/tui/` is a **root presentation layer** with the same dependency access as `src/adapters/inbound/`:
- `src/tui/` may import `application/`, `domain/`, and sibling modules under `src/tui/`.
- `src/tui/` never imports `adapters/outbound/`, `adapters/inbound/`, or `bootstrap/`.
- Give **each screen/component its own subdirectory** under `src/tui/<screen>/` with descriptive filenames (`<screen>.state.ts`, `<screen>.state.test.ts`, `<screen>.view.tsx`, `<screen>.view.test.tsx`).
- Keep **UI state transitions in a pure reducer (`<screen>.state.ts`)** over discriminated unions — enforced pure by oxlint and `dependency-cruiser` (no `ink`, `react`, or Node I/O imports) — and keep Ink hooks (`useInput`, `useApp`, `useEffect`) in `<screen>.view.tsx`.

### Pure TUI state transition (`src/tui/cancel-order/cancel-order.state.ts`)

```typescript
import { match, P } from "ts-pattern";
import type { Order } from "../../domain/orders/models/order.js";
import type { CancelOrderError } from "../../application/orders/flows/cancel/cancel-order.flow.js";

export type CancelViewState =
  | { readonly step: "confirm"; readonly rawOrderId: string }
  | { readonly step: "submitting"; readonly rawOrderId: string }
  | { readonly step: "done"; readonly order: Order }
  | { readonly step: "failed"; readonly error: CancelOrderError }
  | { readonly step: "aborted" };

export type CancelViewEvent =
  | { readonly type: "confirmed" }
  | { readonly type: "aborted" }
  | {
      readonly type: "resolved";
      readonly outcome:
        | { readonly ok: true; readonly order: Order }
        | { readonly ok: false; readonly error: CancelOrderError };
    };

export function reduceCancelView(
  state: CancelViewState,
  event: CancelViewEvent,
): CancelViewState {
  return match([state, event] as const)
    .with([{ step: "confirm" }, { type: "confirmed" }], ([s]) => ({
      step: "submitting" as const,
      rawOrderId: s.rawOrderId,
    }))
    .with([{ step: "confirm" }, { type: "aborted" }], () => ({ step: "aborted" as const }))
    .with([{ step: "submitting" }, { type: "resolved" }], ([, ev]) =>
      ev.outcome.ok
        ? { step: "done" as const, order: ev.outcome.order }
        : { step: "failed" as const, error: ev.outcome.error },
    )
    .with([{ step: "confirm" }, { type: "resolved" }], ([s]) => s)
    .with([{ step: "submitting" }, { type: "confirmed" }], ([s]) => s)
    .with([{ step: "submitting" }, { type: "aborted" }], ([s]) => s)
    .with([{ step: "done" }, P._], ([s]) => s)
    .with([{ step: "failed" }, P._], ([s]) => s)
    .with([{ step: "aborted" }, P._], ([s]) => s)
    .exhaustive();
}
```

### Ink shell component (`src/tui/cancel-order/cancel-order.view.tsx`)

```tsx
import React, { useEffect, useReducer } from "react";
import { Box, Text, useApp, useInput } from "ink";
import type { ResultAsync } from "neverthrow";
import { match } from "ts-pattern";
import type { CancelOrderError } from "../../application/orders/flows/cancel/cancel-order.flow.js";
import type { CustomerId, Order } from "../../domain/orders/models/order.js";
import { reduceCancelView } from "./cancel-order.state.js";

export type RunCancelOrder = (
  actor: CustomerId,
  rawOrderId: string,
) => ResultAsync<Order, CancelOrderError>;

export function CancelOrderPrompt(props: {
  actor: CustomerId;
  rawOrderId: string;
  runCancel: RunCancelOrder;
  onExitCode: (code: number) => void;
}) {
  const { exit } = useApp();
  const [state, dispatch] = useReducer(reduceCancelView, {
    step: "confirm",
    rawOrderId: props.rawOrderId,
  });

  useInput((input, key) => {
    if (state.step !== "confirm") return;
    if (input === "y" || key.return) dispatch({ type: "confirmed" });
    if (input === "n" || key.escape) dispatch({ type: "aborted" });
  });

  useEffect(() => {
    if (state.step === "submitting") {
      props
        .runCancel(props.actor, state.rawOrderId)
        .then((res) =>
          res.match(
            (order) => dispatch({ type: "resolved", outcome: { ok: true, order } }),
            (error) => dispatch({ type: "resolved", outcome: { ok: false, error } }),
          ),
        )
        .catch((err: unknown) => exit(err instanceof Error ? err : new Error(String(err))));
    }
    if (state.step === "done" || state.step === "aborted") exit();
    if (state.step === "failed") {
      props.onExitCode(1);
      exit();
    }
  }, [state]);

  return match(state)
    .with({ step: "confirm" }, (s) => (
      <Text>Cancel order #{s.rawOrderId}? [y/N]</Text>
    ))
    .with({ step: "submitting" }, () => <Text>Cancelling...</Text>)
    .with({ step: "done" }, (s) => <Text color="green">Cancelled #{s.order.id}</Text>)
    .with({ step: "failed" }, (s) => <Text color="red">Failed: {s.error.kind}</Text>)
    .with({ step: "aborted" }, () => <Box><Text dimColor>Aborted.</Text></Box>)
    .exhaustive();
}
```

Test `reduceCancelView` in `cancel-order.state.test.ts` with plain Vitest unit tests (fast, deterministic, zero React/Ink setup), and test keystrokes/frames in `cancel-order.view.test.tsx` with `ink-testing-library` (`render`, `stdin.write`, `lastFrame`).
