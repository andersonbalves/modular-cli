import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { createSessionPort } from "./session-port.js";

afterEach(() => vi.unstubAllGlobals());

test("REQ-AUTH-01/04/05 session port logs in, reports status and logs out", async () => {
  const root = await mkdtemp(join(tmpdir(), "session-port-"));
  const originalFetch = fetch;
  const claims = Buffer.from(JSON.stringify({ sub: "user", name: "User" })).toString("base64url");
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/.well-known/openid-configuration"))
      return Response.json({
        authorization_endpoint: "http://id.example/authorize",
        token_endpoint: "http://id.example/token",
      });
    if (url.pathname === "/authorize") {
      const callback = new URL(url.searchParams.get("redirect_uri")!);
      callback.searchParams.set("state", url.searchParams.get("state")!);
      callback.searchParams.set("code", "code");
      return new Response(null, { status: 302, headers: { location: callback.href } });
    }
    if (url.pathname === "/token")
      return Response.json({
        access_token: `h.${claims}.s`,
        refresh_token: "refresh",
        expires_in: 60,
        scope: "openid",
      });
    return originalFetch(input, init);
  });
  try {
    const port = createSessionPort({
      root,
      identity: {
        issuer: "http://id.example",
        clientId: "cli",
        scopes: ["openid"],
        audiences: [],
        browser: "headless",
      },
      signal: new AbortController().signal,
      writeStderr: () => {},
    });
    expect((await port.status())._unsafeUnwrap()).toEqual({ authenticated: false });
    expect((await port.login())._unsafeUnwrap()).toMatchObject({
      userId: "user",
      userName: "User",
    });
    expect((await port.status())._unsafeUnwrap()).toMatchObject({
      authenticated: true,
      userName: "User",
    });
    expect((await port.logout())._unsafeUnwrap()).toBe(true);
    expect((await port.logout())._unsafeUnwrap()).toBe(false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
