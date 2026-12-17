import { describe, expect, test } from "vitest";
import { computeTrust, hostOfResolved, type TrustInput } from "./compute-trust.js";
import { testPolicy } from "./policy-fixtures.js";

const registry = (over: Partial<TrustInput>): TrustInput => ({
  packageName: "@acme/skills",
  fromRelease: false,
  origin: "registry",
  resolvedHost: "registry.acme.test",
  ...over,
});

describe("REQ-POL-03 computeTrust", () => {
  test("modules and built-in catalog addons from the release are builtin", () => {
    expect(
      computeTrust(testPolicy, {
        packageName: "@modular-cli/addon-manager",
        fromRelease: true,
        origin: "registry",
      }),
    ).toBe("builtin");
    expect(
      computeTrust(testPolicy, {
        packageName: "@modular-cli/addon-skills",
        fromRelease: true,
        origin: "registry",
      }),
    ).toBe("builtin");
  });

  test("a release package that policy does not list is community", () => {
    expect(
      computeTrust(testPolicy, { packageName: "@x/y", fromRelease: true, origin: "registry" }),
    ).toBe("community");
  });

  test("a catalog package from a trusted registry host is official", () => {
    expect(computeTrust(testPolicy, registry({}))).toBe("official");
    expect(computeTrust(testPolicy, registry({ resolvedHost: "LOCALHOST:48873" }))).toBe(
      "official",
    );
  });

  test("a catalog package from a tarball or local directory is community", () => {
    expect(computeTrust(testPolicy, registry({ origin: "tarball" }))).toBe("community");
    expect(computeTrust(testPolicy, registry({ origin: "local" }))).toBe("community");
  });

  test("a catalog package from an untrusted or unknown host is community", () => {
    expect(computeTrust(testPolicy, registry({ resolvedHost: "evil.example" }))).toBe("community");
    expect(computeTrust(testPolicy, registry({ resolvedHost: undefined }))).toBe("community");
  });

  test("a package outside the catalog is community, whatever the host", () => {
    expect(computeTrust(testPolicy, registry({ packageName: "@acme/other" }))).toBe("community");
  });

  test("a same-named module from the addon home is not builtin", () => {
    expect(computeTrust(testPolicy, registry({ packageName: "@modular-cli/addon-manager" }))).toBe(
      "community",
    );
  });

  test("hostOfResolved extracts the lowercase host", () => {
    expect(hostOfResolved("https://Registry.ACME.test/pkg/-/pkg-1.tgz")).toBe("registry.acme.test");
    expect(hostOfResolved("http://localhost:48873/x")).toBe("localhost:48873");
    expect(hostOfResolved("not a url")).toBeUndefined();
    expect(hostOfResolved(undefined)).toBeUndefined();
  });
});
