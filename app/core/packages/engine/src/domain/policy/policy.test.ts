import { describe, expect, test } from "vitest";
import { ANY_ENV, ceilingAllowsEnv } from "./policy.js";

describe("REQ-POL-04 environment ceiling", () => {
  test("allows only listed names, unless the ceiling is the wildcard", () => {
    expect(ceilingAllowsEnv({ auth: false, env: ["A"], spawn: [] }, "A")).toBe(true);
    expect(ceilingAllowsEnv({ auth: false, env: ["A"], spawn: [] }, "B")).toBe(false);
    expect(ceilingAllowsEnv({ auth: false, env: [], spawn: [] }, "A")).toBe(false);
    expect(ceilingAllowsEnv({ auth: false, env: [ANY_ENV], spawn: [] }, "B")).toBe(true);
  });
});
