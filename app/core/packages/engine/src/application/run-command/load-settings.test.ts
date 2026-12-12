import type { StandardSchemaV1 } from "@standard-schema/spec";
import { describe, expect, test } from "vitest";
import { loadAddonSettings } from "./load-settings.js";

/** A hand-written Standard Schema: `limit` must be a number, and it is doubled on output. */
const schema: StandardSchemaV1<unknown, { limit: number }> = {
  "~standard": {
    version: 1,
    vendor: "test",
    validate: (value) => {
      const limit = (value as { limit?: unknown }).limit;
      return typeof limit === "number"
        ? { value: { limit: limit * 2 } }
        : { issues: [{ message: "esperado número", path: ["limit"] }] };
    },
  },
};

describe("REQ-EXEC-02 loadAddonSettings", () => {
  test("without a schema the merged section is used as is", async () => {
    expect((await loadAddonSettings("skills", { a: 1 }, undefined))._unsafeUnwrap()).toEqual({
      a: 1,
    });
  });

  test("with a schema the decoded value is used", async () => {
    const settings = await loadAddonSettings("skills", { limit: 2 }, async () => schema);
    expect(settings._unsafeUnwrap()).toEqual({ limit: 4 });
  });

  test("a decoding failure is INVALID_ADDON_SETTINGS naming skills.limit", async () => {
    const error = (
      await loadAddonSettings("skills", { limit: "abc" }, async () => schema)
    )._unsafeUnwrapErr();
    expect(error.category).toBe("VALIDATION");
    expect(error.code).toBe("INVALID_ADDON_SETTINGS");
    expect(error.message).toContain("skills.limit");
    expect(error.details).toEqual({ addon: "skills" });
  });

  test("a schema that cannot be loaded is ADDON_LOAD_FAILED", async () => {
    const error = (
      await loadAddonSettings("skills", {}, () => Promise.reject(new Error("no schema")))
    )._unsafeUnwrapErr();
    expect(error.code).toBe("ADDON_LOAD_FAILED");
  });

  test("a validator that crashes is reported as is", async () => {
    const crashing: StandardSchemaV1 = {
      "~standard": {
        version: 1,
        vendor: "test",
        validate: () => {
          throw new Error("boom");
        },
      },
    };
    const error = (await loadAddonSettings("skills", {}, async () => crashing))._unsafeUnwrapErr();
    expect(error.code).toBe("SCHEMA_VALIDATOR_CRASHED");
  });

  test("a schema whose output is not an object keeps the merged section", async () => {
    const scalar: StandardSchemaV1 = {
      "~standard": { version: 1, vendor: "test", validate: () => ({ value: 3 }) },
    };
    expect((await loadAddonSettings("a", { x: 1 }, async () => scalar))._unsafeUnwrap()).toEqual({
      x: 1,
    });
  });
});
