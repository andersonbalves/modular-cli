import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { pickVersion, type PublishedVersion } from "./pick-version.js";

const release = (version: string, sdk = "^0.1.0"): PublishedVersion => ({
  version,
  peerDependencies: { "@modular-cli/sdk": sdk },
});

describe("REQ-INST-03 compatible version selection", () => {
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
