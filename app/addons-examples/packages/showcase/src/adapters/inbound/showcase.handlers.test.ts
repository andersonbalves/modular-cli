import { BLOCK_KINDS, EXIT_CODES, exitCodeOf } from "@modular-cli/sdk";
import { createTestContext, renderBlocks, type UiEvent } from "@modular-cli/sdk/testing";
import { describe, expect, test } from "vitest";
import { CATALOG, COMPONENT_ENTRIES } from "../../domain/catalog.js";
import { ERROR_DEMO_CATEGORIES } from "../../domain/error-demos.js";
import {
  blocksHandler,
  catalogHandler,
  demoHandler,
  errorsHandler,
  progressHandler,
  spinnerHandler,
} from "./showcase.handlers.js";

const ctx = () => createTestContext({ addonId: "showcase" });
const input = (options: Record<string, string | number | boolean | undefined> = {}) => ({
  args: {},
  options,
});

describe("showcase catalog", () => {
  test("REQ-SHOW-02 returns a table block and every entry as data", async () => {
    const out = (await catalogHandler.execute(input(), ctx()))._unsafeUnwrap();
    const table = out.blocks?.[0];
    expect(table?.kind).toBe("table");
    // The summaries stay in `data`: the table keeps every command readable at 80 columns.
    expect(table?.kind === "table" ? table.columns.map(({ key }) => key) : []).toEqual([
      "kind",
      "title",
      "where",
    ]);
    const data = out.data as { id: string; kind: string; where: string }[];
    expect(data.map(({ id }) => id)).toEqual(CATALOG.map(({ id }) => id));
    expect(data.every(({ kind, where }) => kind !== "" && where.startsWith("showcase "))).toBe(
      true,
    );
  });
});

describe("showcase blocks", () => {
  test.each(BLOCK_KINDS)("REQ-SHOW-07 --kind %s renders only that kind", async (kind) => {
    const out = (await blocksHandler.execute(input({ kind }), ctx()))._unsafeUnwrap();
    expect(out.blocks?.length).toBeGreaterThan(0);
    expect(out.blocks?.every((block) => block.kind === kind)).toBe(true);
  });

  test("REQ-SHOW-07 without --kind renders every kind, each under a section", async () => {
    const out = (await blocksHandler.execute(input(), ctx()))._unsafeUnwrap();
    expect(out.blocks?.every((block) => block.kind === "section")).toBe(true);
    expect(out.blocks?.map((block) => (block.kind === "section" ? block.title : ""))).toEqual([
      ...BLOCK_KINDS,
    ]);
  });

  test("REQ-SHOW-07 an unknown kind fails listing the valid kinds", async () => {
    const error = (await blocksHandler.execute(input({ kind: "nope" }), ctx()))._unsafeUnwrapErr();
    expect(error.category).toBe("VALIDATION");
    expect(error.code).toBe("INVALID_BLOCK_KIND");
    expect(exitCodeOf(error)).toBe(2);
    for (const kind of BLOCK_KINDS) expect(error.message).toContain(kind);
  });

  test("REQ-SHOW-08 two runs render the same text", async () => {
    const render = async () =>
      renderBlocks((await blocksHandler.execute(input(), ctx()))._unsafeUnwrap().blocks ?? [], {
        width: 80,
      });
    expect(await render()).toBe(await render());
  });
});

const run = async (
  handler: typeof progressHandler,
  options: Record<string, string | number | boolean | undefined>,
) => {
  const context = ctx();
  const out = (await handler.execute(input(options), context))._unsafeUnwrap();
  return { out, events: context.captures.ui as readonly UiEvent[] };
};

describe("showcase progress", () => {
  test("REQ-SHOW-07 advances once per step and ends done", async () => {
    const { events, out } = await run(progressHandler, { steps: 3, delay: 0 });
    expect(events).toEqual([
      { type: "progress.start", total: 3, label: "Demonstração" },
      { type: "progress.advance" },
      { type: "progress.advance" },
      { type: "progress.advance" },
      { type: "progress.done" },
    ]);
    expect(out.data).toEqual({ steps: 3, completed: 3, failed: false });
  });

  test("REQ-SHOW-07 --fail stops halfway and marks the bar failed", async () => {
    const { events, out } = await run(progressHandler, { steps: 4, delay: 0, fail: true });
    expect(events.at(-1)).toEqual({ type: "progress.fail" });
    expect(events.filter(({ type }) => type === "progress.advance")).toHaveLength(2);
    expect(out.data).toEqual({ steps: 4, completed: 2, failed: true });
  });

  test("REQ-SHOW-07 waits --delay ms between steps", async () => {
    const started = Date.now();
    await run(progressHandler, { steps: 2, delay: 30 });
    expect(Date.now() - started).toBeGreaterThanOrEqual(50);
  });
});

describe("showcase spinner", () => {
  test("REQ-SHOW-07 ends in success", async () => {
    const { events } = await run(spinnerHandler, { delay: 0 });
    expect(events.map(({ type }) => type)).toEqual([
      "spinner.start",
      "spinner.update",
      "spinner.succeed",
    ]);
  });

  test("REQ-SHOW-07 --fail ends in failure", async () => {
    const { events } = await run(spinnerHandler, { delay: 0, fail: true });
    expect(events.at(-1)?.type).toBe("spinner.fail");
  });
});

describe("showcase errors", () => {
  test.each([
    ["validation", "VALIDATION"],
    ["not-found", "NOT_FOUND"],
    ["conflict", "CONFLICT"],
    ["network", "NETWORK"],
    ["auth", "AUTH"],
    ["internal", "INTERNAL"],
  ] as const)("REQ-SHOW-07 --category %s fails as %s", async (category, expectedCategory) => {
    const error = (await errorsHandler.execute(input({ category }), ctx()))._unsafeUnwrapErr();
    expect(error.category).toBe(expectedCategory);
    expect(error.hint).toBeTruthy();
    expect(exitCodeOf(error)).toBe(EXIT_CODES[expectedCategory]);
  });

  test("REQ-SHOW-07 an unknown or missing category fails listing the valid ones", async () => {
    for (const options of [{ category: "nope" }, {}]) {
      const error = (await errorsHandler.execute(input(options), ctx()))._unsafeUnwrapErr();
      expect(error.code).toBe("INVALID_CATEGORY");
      expect(exitCodeOf(error)).toBe(2);
      for (const id of ERROR_DEMO_CATEGORIES) expect(error.message).toContain(id);
    }
  });
});

describe("showcase demo", () => {
  const demo = (component: string | undefined) =>
    demoHandler.execute({ args: { component }, options: {} }, ctx());

  test("REQ-SHOW-10 an unknown component fails as VALIDATION and lists the names", async () => {
    const error = (await demo("Nope"))._unsafeUnwrapErr();
    expect(error.category).toBe("VALIDATION");
    expect(error.code).toBe("UNKNOWN_COMPONENT");
    expect(exitCodeOf(error)).toBe(2);
    expect(error.message).toContain("Nope");
    const names = COMPONENT_ENTRIES.map(({ id }) => id);
    for (const name of names) expect(error.message).toContain(name);
    expect(error.details).toEqual({ components: names.join(", ") });
  });

  test("REQ-SHOW-10 a block or ui entry is not a component", async () => {
    expect((await demo("block:table"))._unsafeUnwrapErr().code).toBe("UNKNOWN_COMPONENT");
  });

  test("REQ-SHOW-10 a known component without a terminal fails as TUI_REQUIRED", async () => {
    const error = (await demo("SelectList"))._unsafeUnwrapErr();
    expect(error.category).toBe("VALIDATION");
    expect(error.code).toBe("TUI_REQUIRED");
    expect(exitCodeOf(error)).toBe(2);
  });
});
