import { createTestContext } from "@modular-cli/sdk/testing";
import { describe, expect, test } from "vitest";
import { askHandler, sayHandler } from "./hello.handlers.js";

const context = createTestContext({ addonId: "hello" });
const input = (name?: string) => ({ args: name === undefined ? {} : { name }, options: {} });

describe("hello handlers", () => {
  test("say greets the name, or the world", async () => {
    const world = (await sayHandler.execute(input(), context))._unsafeUnwrap();
    expect(world.data).toMatchObject({ name: "mundo" });
    const ana = (await sayHandler.execute(input("Ana"), context))._unsafeUnwrap();
    expect(ana.blocks).toEqual([{ kind: "status", level: "success", text: "Olá, Ana!" }]);
  });

  test("ask requires the name in headless mode", async () => {
    const missing = await askHandler.execute(input(), context);
    expect(missing._unsafeUnwrapErr().code).toBe("NAME_REQUIRED");
    expect((await askHandler.execute(input("Ana"), context)).isOk()).toBe(true);
  });
});
