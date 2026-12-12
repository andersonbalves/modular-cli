import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { createEmbeddedPolicySource, embeddedPolicy } from "./embedded-policy.js";

const read = (relative: string): string => readFileSync(new URL(relative, import.meta.url), "utf8");

describe("ADR 0009: the shipped CLI runs the embedded policy", () => {
  test("bin.ts starts the process without any policy override", () => {
    const source = read("../bin.ts");
    expect(source).toContain("await runProcess();");
    expect(source).not.toMatch(/policy/i);
  });

  test("wire defaults to the embedded policy source", () => {
    const source = read("./wire.ts");
    expect(source).toContain("options.policySource ?? createEmbeddedPolicySource()");
  });

  test("the embedded source serves exactly the embedded policy", () => {
    const loaded = createEmbeddedPolicySource().load();
    expect(loaded._unsafeUnwrap()).toBe(embeddedPolicy);
  });
});
