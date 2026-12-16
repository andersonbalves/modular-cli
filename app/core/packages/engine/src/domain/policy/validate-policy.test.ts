import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { testPolicy } from "./policy-fixtures.js";
import { validatePolicy } from "./validate-policy.js";

const clone = (): Record<string, unknown> => structuredClone(testPolicy) as never;

const issuesOf = (raw: unknown): string => {
  const result = validatePolicy(raw);
  expect(result.isErr()).toBe(true);
  const error = result._unsafeUnwrapErr();
  expect(error.category).toBe("INTERNAL");
  expect(error.code).toBe("INVALID_POLICY");
  return String(error.details?.["issues"]);
};

describe("REQ-POL-02 validatePolicy", () => {
  test.each(["issuer", "clientId", "scopes", "audiences", "browser"])(
    "requires identity.%s",
    (field) => {
      const raw = clone();
      raw["identity"] = {
        issuer: "http://localhost:58085/default",
        clientId: "cli",
        scopes: ["openid"],
        audiences: ["localhost:58086"],
        browser: "headless",
      };
      delete (raw["identity"] as Record<string, unknown>)[field];
      expect(issuesOf(raw)).toContain(`identity.${field}`);
    },
  );

  test.each(["http://example.org", "ftp://localhost", "not a url"])(
    "rejects issuer %s",
    (issuer) => {
      const raw = clone();
      raw["identity"] = {
        issuer,
        clientId: "cli",
        scopes: ["openid"],
        audiences: ["localhost:58086"],
        browser: "headless",
      };
      expect(issuesOf(raw)).toContain("identity.issuer");
    },
  );

  test("rejects an unknown browser adapter", () => {
    const raw = clone();
    raw["identity"] = {
      issuer: "https://example.org",
      clientId: "cli",
      scopes: ["openid"],
      audiences: ["localhost:58086"],
      browser: "unknown",
    };
    expect(issuesOf(raw)).toContain("identity.browser");
  });
  test("accepts a valid policy", () => {
    expect(validatePolicy(clone())._unsafeUnwrap()).toEqual(testPolicy);
  });

  test("defaults installScripts to an empty list", () => {
    const raw = clone();
    delete (raw["catalog"] as Record<string, unknown>[])[0]!["installScripts"];
    expect(validatePolicy(raw)._unsafeUnwrap().catalog[0]!.installScripts).toEqual([]);
  });

  test("rejects a community ceiling with auth: true", () => {
    const raw = clone();
    raw["communityCeiling"] = { auth: true, env: [] };
    expect(issuesOf(raw)).toContain("communityCeiling.auth");
  });

  test("rejects a duplicate package across modules and catalog", () => {
    const raw = clone();
    (raw["catalog"] as Record<string, unknown>[]).push({
      ...(raw["catalog"] as Record<string, unknown>[])[0],
      packageName: "@modular-cli/addon-manager",
    });
    expect(issuesOf(raw)).toContain("pacote duplicado: @modular-cli/addon-manager");
  });

  test("rejects an invalid registry host", () => {
    const raw = clone();
    raw["trustedRegistries"] = ["https://evil.example/path"];
    expect(issuesOf(raw)).toContain("trustedRegistries[0]");
  });

  test.each([
    ["not an object", 42],
    ["null", null],
    ["an array", []],
  ])("rejects %s", (_name, raw) => {
    expect(issuesOf(raw)).toContain("objeto");
  });

  test("reports every malformed section", () => {
    const issues = issuesOf({
      modules: [1, { packageName: "", ceiling: { auth: "x", env: ["bad name"] } }],
      catalog: [null, { packageName: "a", builtin: "no", installScripts: 3, ceiling: 1 }],
      trustedRegistries: "x",
      allowAddonInstall: 1,
      communityCeiling: [],
    });
    for (const expected of [
      "modules[0]",
      "modules[1].packageName",
      "modules[1].ceiling.auth",
      "modules[1].ceiling.env[0]",
      "catalog[0]",
      "catalog[1].label",
      "catalog[1].builtin",
      "catalog[1].installScripts",
      "catalog[1].ceiling",
      "trustedRegistries",
      "allowAddonInstall",
      "allowCommunityAddons",
      "communityCeiling",
    ]) {
      expect(issues).toContain(expected);
    }
  });

  test("rejects a ceiling whose env is not a list", () => {
    const raw = clone();
    raw["communityCeiling"] = { auth: false, env: "ALL" };
    expect(issuesOf(raw)).toContain("communityCeiling.env");
  });

  test("never throws on arbitrary input (property)", () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        const result = validatePolicy(raw);
        expect(result.isOk() || result.isErr()).toBe(true);
      }),
    );
  });
});
