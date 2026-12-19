import { validatePolicy } from "@modular-cli/engine";
import { describe, expect, test } from "vitest";
import { createEmbeddedPolicySource, embeddedPolicy } from "./embedded-policy.js";

describe("REQ-POL-01/02 embedded policy", () => {
  test("is valid, so an invalid policy cannot be released", () => {
    const result = validatePolicy(embeddedPolicy);
    expect(result.isOk()).toBe(true);
  });

  test("lists the two modules, an empty catalog and a community ceiling without auth", () => {
    const policy = validatePolicy(embeddedPolicy)._unsafeUnwrap();
    expect(policy.modules.map((module) => module.packageName)).toEqual([
      "@modular-cli/auth-manager",
      "@modular-cli/addon-manager",
      "@modular-cli/config-manager",
      "@modular-cli/self-manager",
    ]);
    expect(policy.catalog).toEqual([]);
    expect(policy.communityCeiling.auth).toBe(false);
  });

  test("the embedded source returns the policy it was given", () => {
    expect(createEmbeddedPolicySource().load()._unsafeUnwrap()).toBe(embeddedPolicy);
    const custom = { custom: true };
    expect(createEmbeddedPolicySource(custom).load()._unsafeUnwrap()).toBe(custom);
  });

  test("a community ceiling with auth is rejected with INVALID_POLICY (what the gate protects against)", () => {
    const broken = { ...embeddedPolicy, communityCeiling: { auth: true, env: [], spawn: [] } };
    const error = validatePolicy(broken)._unsafeUnwrapErr();
    expect(error.code).toBe("INVALID_POLICY");
  });
});
