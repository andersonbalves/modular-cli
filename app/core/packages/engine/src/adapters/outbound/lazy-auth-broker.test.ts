import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { createLazyAuthBroker } from "./lazy-auth-broker.js";
import { createTokenStore } from "./token-store.js";

afterEach(() => vi.unstubAllGlobals());

test("REQ-AUTH-06 lazy broker discovers issuer and refreshes expired session", async () => {
  const root = await mkdtemp(join(tmpdir(), "lazy-auth-"));
  try {
    const claims = Buffer.from(JSON.stringify({ sub: "user", name: "User" })).toString("base64url");
    await createTokenStore(root).write({
      schemaVersion: 1,
      accessToken: "old",
      refreshToken: "refresh",
      expiresAt: 0,
      scopes: ["openid"],
      claims: { sub: "user", name: "User" },
    });
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ token_endpoint: "https://id.example/token" }))
      .mockResolvedValueOnce(
        Response.json({ access_token: `h.${claims}.s`, refresh_token: "next", expires_in: 60 }),
      );
    vi.stubGlobal("fetch", fetcher);
    const broker = createLazyAuthBroker({
      root,
      identity: {
        issuer: "https://id.example",
        clientId: "cli",
        scopes: ["openid"],
        audiences: [],
        browser: "headless",
      },
      granted: true,
      signal: new AbortController().signal,
      onDenied: () => {},
    });
    expect((await broker.requireSession())._unsafeUnwrap().userId).toBe("user");
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect((await createTokenStore(root).read())?.refreshToken).toBe("next");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
