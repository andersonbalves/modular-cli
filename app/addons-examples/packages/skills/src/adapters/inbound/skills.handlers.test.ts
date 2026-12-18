import { createTestContext } from "@modular-cli/sdk/testing";
import { describe, expect, test } from "vitest";
import { installSkillHandler, listSkillHandler } from "./skills.handlers.js";

const context = createTestContext({ addonId: "skills" });
const install = async (name?: string) =>
  installSkillHandler.execute({ args: name === undefined ? {} : { name }, options: {} }, context);

describe("skills handlers", () => {
  test("lists the catalog with a readable installed column", async () => {
    const result = await listSkillHandler.execute({ args: {}, options: {} }, context);
    const [table] = result._unsafeUnwrap().blocks ?? [];
    expect(table?.kind === "table" ? table.rows.map((r) => r["installed"]) : []).toEqual([
      "sim",
      "não",
    ]);
  });

  test("installs a known skill and rejects the rest", async () => {
    expect((await install("fcis-review"))._unsafeUnwrap().data).toMatchObject({ installed: true });
    expect((await install())._unsafeUnwrapErr().code).toBe("INVALID_SKILL_NAME");
    expect((await install("nope"))._unsafeUnwrapErr().code).toBe("SKILL_NOT_FOUND");
  });
});
