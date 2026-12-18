import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { snapshotOf } from "./snapshot-fixtures.js";
import { projectHealth } from "./health.js";

describe("REQ-DIAG-01 health projection", () => {
  test("REQ-DIAG-01 property: no file content reaches the report", () => {
    const content = fc.string().map((text) => `secret-canary${text}`);
    fc.assert(
      fc.property(content, content, content, (config, state, journal) => {
        const snapshot = snapshotOf([{ name: "alpha" }], {
          config: `cli:\n  ${config}: 1`,
          state: JSON.stringify({ schemaVersion: 1, addons: { alpha: { note: state } } }),
          journal,
        });
        expect(JSON.stringify(projectHealth(snapshot))).not.toContain("secret-canary");
      }),
    );
  });
});
