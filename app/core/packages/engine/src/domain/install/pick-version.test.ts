import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { pickVersion, type PublishedVersion } from "./pick-version.js";

const release = (version: string, sdk = "^0.1.0"): PublishedVersion => ({
  version,
  peerDependencies: { "@modular-cli/sdk": sdk },
});

describe("REQ-INST-03 compatible version selection", () => {
  test("chooses the highest compatible version", () => {
    expect(
      pickVersion([release("1.4.0"), release("2.0.0", "^1.0.0")], "*", "0.1.3")._unsafeUnwrap()
        .version,
    ).toBe("1.4.0");
  });

  test("accepts the version resolved by a dist-tag", () => {
    expect(pickVersion(release("1.2.0"), "next", "0.1.3")._unsafeUnwrap().version).toBe("1.2.0");
  });

  test("handles npm's string response when the SDK peer is missing", () => {
    expect(pickVersion("1.0.0", "*", "0.1.3")._unsafeUnwrapErr().hint).toContain("1.0.0");
  });

  test("uses standard SDK prerelease compatibility", () => {
    expect(pickVersion(release("1.0.0", "^0.1.0"), "*", "0.1.1-beta.1").isErr()).toBe(true);
    expect(pickVersion(release("1.0.0", ">=0.1.1-beta.1 <0.2.0"), "*", "0.1.1-beta.1").isOk()).toBe(
      true,
    );
  });

  test("includes prereleases only when the requested range admits them", () => {
    const versions = [release("1.0.0"), release("2.0.0-beta.1")];
    expect(pickVersion(versions, "*", "0.1.3")._unsafeUnwrap().version).toBe("1.0.0");
    expect(pickVersion(versions, ">=2.0.0-beta.1", "0.1.3")._unsafeUnwrap().version).toBe(
      "2.0.0-beta.1",
    );
  });

  test("reports versions and SDK ranges when none qualify", () => {
    const error = pickVersion([release("2.0.0", "^1.0.0")], "*", "0.1.3")._unsafeUnwrapErr();
    expect(error.code).toBe("NO_COMPATIBLE_VERSION");
    expect(error.hint).toContain("2.0.0");
    expect(error.hint).toContain("^1.0.0");
  });

  test("result is the maximum compatible semantic version (property)", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 10 }), { minLength: 1, maxLength: 20 }),
        (patches) => {
          const versions = patches.map((patch) => release(`1.0.${patch}`));
          const result = pickVersion(versions, "^1.0.0", "0.1.3");
          expect(result._unsafeUnwrap().version).toBe(`1.0.${Math.max(...patches)}`);
        },
      ),
    );
  });
});
