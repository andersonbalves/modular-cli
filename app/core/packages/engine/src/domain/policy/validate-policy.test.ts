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
        issuer: "http://localhost:48085/default",
        clientId: "cli",
        scopes: ["openid"],
        audiences: ["localhost:48086"],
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
        audiences: ["localhost:48086"],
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
      audiences: ["localhost:48086"],
      browser: "unknown",
    };
    expect(issuesOf(raw)).toContain("identity.browser");
  });
  describe("telemetry section", () => {
    const withTelemetry = (patch: Record<string, unknown>): Record<string, unknown> => {
      const raw = clone();
      raw["telemetry"] = { ...(raw["telemetry"] as Record<string, unknown>), ...patch };
      return raw;
    };

    test("is required", () => {
      const raw = clone();
      delete raw["telemetry"];
      expect(issuesOf(raw)).toContain("telemetry: deve ser um objeto");
    });

    test.each(["endpoint", "propagationTargets", "outboxMaxBytes", "sampleRate", "auditAlwaysOn"])(
      "requires telemetry.%s",
      (field) => {
        const raw = clone();
        delete (raw["telemetry"] as Record<string, unknown>)[field];
        expect(issuesOf(raw)).toContain(`telemetry.${field}`);
      },
    );

    test.each(["not a url", "ftp://collector.acme.test", "collector.acme.test:4318", 7])(
      "rejects endpoint %s",
      (endpoint) => {
        expect(issuesOf(withTelemetry({ endpoint }))).toContain("telemetry.endpoint");
      },
    );

    test("keeps the endpoint without a trailing slash", () => {
      const policy = validatePolicy(withTelemetry({ endpoint: "https://otel.acme.test/" }));
      expect(policy._unsafeUnwrap().telemetry.endpoint).toBe("https://otel.acme.test");
    });

    test.each([1.5, -0.1, Number.NaN, "0.5", null])("rejects sampleRate %s", (sampleRate) => {
      expect(issuesOf(withTelemetry({ sampleRate }))).toContain("telemetry.sampleRate");
    });

    test.each([0, 0.25, 1])("accepts sampleRate %s", (sampleRate) => {
      const policy = validatePolicy(withTelemetry({ sampleRate }))._unsafeUnwrap();
      expect(policy.telemetry.sampleRate).toBe(sampleRate);
    });

    test.each([0, -1, 1.5, "10", Number.POSITIVE_INFINITY])(
      "rejects outboxMaxBytes %s",
      (outboxMaxBytes) => {
        expect(issuesOf(withTelemetry({ outboxMaxBytes }))).toContain("telemetry.outboxMaxBytes");
      },
    );

    test.each([["https://api.acme.test"], ["api acme"], [42]])(
      "rejects propagation target %s",
      (target) => {
        expect(issuesOf(withTelemetry({ propagationTargets: [target] }))).toContain(
          "telemetry.propagationTargets[0]",
        );
      },
    );

    test("rejects propagationTargets that is not a list", () => {
      expect(issuesOf(withTelemetry({ propagationTargets: "api.acme.test" }))).toContain(
        "telemetry.propagationTargets",
      );
    });

    test("rejects a non-boolean auditAlwaysOn", () => {
      expect(issuesOf(withTelemetry({ auditAlwaysOn: "yes" }))).toContain(
        "telemetry.auditAlwaysOn",
      );
    });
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
    raw["communityCeiling"] = { auth: true, env: [], spawn: [] };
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

  test("REQ-POL-06 rejects a ceiling without spawn, naming it", () => {
    const raw = clone();
    delete (raw["communityCeiling"] as Record<string, unknown>)["spawn"];
    expect(issuesOf(raw)).toContain("communityCeiling.spawn");
    const modules = clone();
    delete (modules["modules"] as { ceiling: Record<string, unknown> }[])[0]!.ceiling["spawn"];
    expect(issuesOf(modules)).toContain("modules[0].ceiling.spawn");
  });

  test("REQ-POL-06 rejects an invalid executable name and accepts the wildcard", () => {
    const raw = clone();
    (raw["communityCeiling"] as Record<string, unknown>)["spawn"] = ["../sh"];
    expect(issuesOf(raw)).toContain("communityCeiling.spawn[0]");
    const ok = clone();
    (ok["communityCeiling"] as Record<string, unknown>)["spawn"] = ["*", "devin"];
    expect(validatePolicy(ok).isOk()).toBe(true);
  });
});
