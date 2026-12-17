import { describe, expect, test } from "vitest";
import { testPolicy } from "../../domain/policy/policy-fixtures.js";
import { createPolicyView } from "./policy-view.js";

describe("REQ-MOD-02 policy view", () => {
  const view = createPolicyView(testPolicy);

  test("exposes the policy data without install scripts", () => {
    expect(view.catalog).toHaveLength(testPolicy.catalog.length);
    expect(view.catalog[0]).not.toHaveProperty("installScripts");
    expect(view.trustedRegistries).toEqual(testPolicy.trustedRegistries);
    expect(view.trustedRegistries).not.toBe(testPolicy.trustedRegistries);
  });

  test("evaluates trust and permissions for a described package", () => {
    const evaluated = view.evaluate({
      packageName: "@acme/unknown",
      origin: "registry",
      declared: { env: ["SECRET"] },
    });
    expect(evaluated.trustTier).toBe("community");
    expect(evaluated.effective.env).toEqual([]);
  });
});
