import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { isSpanId, isTraceId, newSpanId, newTraceId } from "./ids.js";
import { auditAttributes } from "./span-record.js";

describe("REQ-EXEC-04 W3C ids", () => {
  test("sizes: 128-bit trace id and 64-bit span id as lowercase hex", () => {
    expect(isTraceId("0123456789abcdef0123456789abcdef")).toBe(true);
    expect(isSpanId("0123456789abcdef")).toBe(true);
    expect(isTraceId("0123456789abcdef")).toBe(false);
    expect(isSpanId("0123456789abcdef0123456789abcdef")).toBe(false);
    expect(isTraceId("0123456789ABCDEF0123456789ABCDEF")).toBe(false);
  });

  test("all-zero ids are invalid and are redrawn", () => {
    expect(isTraceId("0".repeat(32))).toBe(false);
    expect(isSpanId("0".repeat(16))).toBe(false);
    const draws = ["0".repeat(32), "a".repeat(32)];
    expect(newTraceId(() => draws.shift()!)).toBe("a".repeat(32));
    const spanDraws = ["0".repeat(16), "b".repeat(16)];
    expect(newSpanId(() => spanDraws.shift()!)).toBe("b".repeat(16));
  });

  test("generated ids are always valid (property)", () => {
    const hex = (bytes: number): string =>
      fc.sample(fc.stringMatching(new RegExp(`^[0-9a-f]{${bytes * 2}}$`)), 1)[0]!;
    fc.assert(
      fc.property(fc.constant(null), () => {
        expect(isTraceId(newTraceId(hex))).toBe(true);
        expect(isSpanId(newSpanId(hex))).toBe(true);
      }),
      { numRuns: 20 },
    );
  });

  test("audit attributes carry addon, tier and origin", () => {
    expect(
      auditAttributes(
        { addonId: "skills", trustTier: "community", origin: "tarball" },
        { permission: "auth" },
      ),
    ).toEqual({ addon: "skills", trustTier: "community", origin: "tarball", permission: "auth" });
    expect(auditAttributes({ addonId: "m", trustTier: "builtin" }, {})).toEqual({
      addon: "m",
      trustTier: "builtin",
    });
  });
});
