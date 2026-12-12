import fc from "fast-check";
import { describe, expect, test } from "vitest";
import {
  authorizationUrl,
  decodeClaims,
  isExpired,
  pkceChallenge,
  sameState,
  stateFromBytes,
  verifierFromBytes,
} from "./auth.js";

describe("REQ-AUTH-01 authentication decisions", () => {
  test("computes the RFC 7636 S256 vector", () => {
    expect(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });
  test("generates valid verifiers from injected bytes", () => {
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 32, maxLength: 32 }), (bytes) => {
        expect(verifierFromBytes(bytes)).toMatch(/^[A-Za-z0-9._~-]{43,128}$/);
      }),
    );
  });
  test("checks state exactly", () => {
    expect(stateFromBytes(new Uint8Array([1, 2, 3]))).toBe("AQID");
    expect(sameState("state", "state")).toBe(true);
    expect(sameState("state", "other")).toBe(false);
    expect(sameState("state", null)).toBe(false);
  });
  test("builds an authorization URL with PKCE and loopback callback", () => {
    const url = new URL(
      authorizationUrl("https://id.example/authorize", {
        clientId: "cli",
        redirectUri: "http://127.0.0.1:1234/callback",
        scopes: ["openid", "profile"],
        state: "state",
        challenge: "challenge",
      }),
    );
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      response_type: "code",
      client_id: "cli",
      redirect_uri: "http://127.0.0.1:1234/callback",
      scope: "openid profile",
      state: "state",
      code_challenge: "challenge",
      code_challenge_method: "S256",
    });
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
  test("treats tokens within 30 seconds of expiry as expired", () => {
    expect(isExpired(130_000, 100_000)).toBe(true);
    expect(isExpired(130_001, 100_000)).toBe(false);
  });
});
