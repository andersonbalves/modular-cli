import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decodeClaims, verifierFromBytes } from "./auth.js";

describe("REQ-AUTH-01 authentication decisions", () => {
  test("generates valid verifiers from injected bytes", () => {
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 32, maxLength: 32 }), (bytes) => {
        expect(verifierFromBytes(bytes)).toMatch(/^[A-Za-z0-9._~-]{43,128}$/);
      }),
    );
  });
  test("decodes claims and rejects malformed input without throwing", () => {
    const payload = Buffer.from(JSON.stringify({ sub: "user", name: "Name" })).toString(
      "base64url",
    );
    expect(decodeClaims(`header.${payload}.signature`)).toEqual({ sub: "user", name: "Name" });
    fc.assert(
      fc.property(fc.string(), (token) => {
        expect(() => decodeClaims(token)).not.toThrow();
      }),
    );
  });
});
