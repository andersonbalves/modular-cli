import { describe, expect, test } from "vitest";
import { ANY_ENV, ceilingAllowsEnv } from "./policy.js";

describe("REQ-POL-04 environment ceiling", () => {
  test("allows only listed names, unless the ceiling is the wildcard", () => {
    expect(ceilingAllowsEnv({ auth: false, env: ["A"] }, "A")).toBe(true);
    expect(ceilingAllowsEnv({ auth: false, env: ["A"] }, "B")).toBe(false);
    expect(ceilingAllowsEnv({ auth: false, env: [] }, "A")).toBe(false);
    expect(ceilingAllowsEnv({ auth: false, env: [ANY_ENV] }, "B")).toBe(true);
  });
});
