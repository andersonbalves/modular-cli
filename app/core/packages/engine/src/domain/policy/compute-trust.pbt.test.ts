import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { computeTrust, type TrustInput } from "./compute-trust.js";
import { testPolicy } from "./policy-fixtures.js";

const registry = (over: Partial<TrustInput>): TrustInput => ({
  packageName: "@acme/skills",
  fromRelease: false,
  origin: "registry",
  resolvedHost: "registry.acme.test",
  ...over,
});

describe("REQ-POL-03 computeTrust", () => {
  test("never official outside the catalog, from a tarball or from an untrusted host (property)", () => {
    const input = fc.record({
      packageName: fc.constantFrom("@acme/skills", "@acme/other", "@modular-cli/addon-manager"),
      fromRelease: fc.constant(false),
      origin: fc.constantFrom("registry", "tarball", "local"),
      resolvedHost: fc.option(
        fc.constantFrom("registry.acme.test", "evil.example", "localhost:48873"),
        { nil: undefined },
      ),
    });
    fc.assert(
      fc.property(input, (value) => {
        const tier = computeTrust(testPolicy, value);
        if (tier === "official") {
          expect(value.packageName).toBe("@acme/skills");
          expect(value.origin).toBe("registry");
          expect(testPolicy.trustedRegistries).toContain(value.resolvedHost);
        }
        expect(tier).not.toBe("builtin");
      }),
    );
  });

  test("ignores any trustTier carried by the manifest (property)", () => {
    fc.assert(
      fc.property(fc.anything(), (manifestLike) => {
        const withManifest = {
          ...registry({ packageName: "@acme/unknown" }),
          manifest: manifestLike,
        };
        expect(computeTrust(testPolicy, withManifest)).toBe("community");
      }),
    );
  });
});
