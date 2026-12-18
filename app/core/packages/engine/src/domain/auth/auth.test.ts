import { describe, expect, test } from "vitest";
import { authorizationUrl, isExpired, pkceChallenge, sameState, stateFromBytes } from "./auth.js";

describe("REQ-AUTH-01 authentication decisions", () => {
  test("computes the RFC 7636 S256 vector", () => {
    expect(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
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
  test("treats tokens within 30 seconds of expiry as expired", () => {
    expect(isExpired(130_000, 100_000)).toBe(true);
    expect(isExpired(130_001, 100_000)).toBe(false);
  });
});
