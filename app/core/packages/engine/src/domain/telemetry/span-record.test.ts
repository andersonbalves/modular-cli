import { describe, expect, test } from "vitest";
import { auditAttributes } from "./span-record.js";

describe("REQ-POL-05 audit attributes", () => {
  test("carries the scope and the extra attributes", () => {
    const scope = { addonId: "a", trustTier: "community" } as const;
    expect(auditAttributes(scope, { variable: "X" })).toEqual({
      addon: "a",
      trustTier: "community",
      variable: "X",
    });
    expect(auditAttributes({ ...scope, origin: "tarball" }, {})).toEqual({
      addon: "a",
      trustTier: "community",
      origin: "tarball",
    });
  });
});
