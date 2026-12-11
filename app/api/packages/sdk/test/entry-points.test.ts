import { describe, expect, test } from "vitest";

describe("package entry points", () => {
  test("the main entry resolves by package name", async () => {
    const main = await import("@modular-cli/sdk");
    expect(main).toBeTypeOf("object");
  });

  test("the testing entry resolves by package name", async () => {
    const testing = await import("@modular-cli/sdk/testing");
    expect(testing).toBeTypeOf("object");
  });

  test("the envelope schema resolves by package name", () => {
    expect(import.meta.resolve("@modular-cli/sdk/schemas/envelope.v1.json")).toMatch(
      /schemas\/envelope\.v1\.json$/,
    );
  });
});
