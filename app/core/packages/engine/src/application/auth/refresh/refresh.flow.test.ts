import { expect, test, vi } from "vitest";
import { refreshFlow, type RefreshDependencies } from "./refresh.flow.js";
import type { StoredTokens } from "../../../adapters/outbound/auth/token-store.js";

const tokens = {
  schemaVersion: 1 as const,
  accessToken: "old",
  refreshToken: "refresh",
  expiresAt: 0,
  scopes: ["openid"],
  claims: { sub: "u", name: "User" },
};
const setup = () => {
  let current: StoredTokens = tokens;
  const claims = Buffer.from(JSON.stringify({ sub: "u", name: "User" })).toString("base64url");
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
    Response.json({
      access_token: `header.${claims}.sig`,
      refresh_token: "next",
      expires_in: 60,
      scope: "openid",
    }),
  );
  const remove = vi.fn(async () => {});
  let chain = Promise.resolve();
  const deps: RefreshDependencies = {
    issuer: "https://issuer.example",
    clientId: "cli",
    tokenEndpoint: "https://issuer.example/token",
    now: () => 1000,
    fetcher,
    store: {
      read: async () => current,
      write: async (value) => {
        current = value;
      },
      delete: remove,
    },
    withAuthLock: async (work) => {
      const prior = chain;
      let release = () => {};
      chain = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prior;
      try {
        return await work();
      } finally {
        release();
      }
    },
  };
  return { deps, fetcher, remove };
};

test("REQ-AUTH-06 concurrent expiry refreshes only once", async () => {
  const { deps, fetcher } = setup();
  const [a, b] = await Promise.all([
    refreshFlow(deps, { kind: "expired" }, new AbortController().signal),
    refreshFlow(deps, { kind: "expired" }, new AbortController().signal),
  ]);
  expect(a.isOk() && b.isOk()).toBe(true);
  expect(fetcher).toHaveBeenCalledOnce();
});

test("REQ-AUTH-06 401 refreshes an unexpired rejected token only once", async () => {
  const { deps, fetcher } = setup();
  await deps.store.write({ ...tokens, expiresAt: 100_000 });
  const [a, b] = await Promise.all([
    refreshFlow(deps, { kind: "rejected", accessToken: "old" }, new AbortController().signal),
    refreshFlow(deps, { kind: "rejected", accessToken: "old" }, new AbortController().signal),
  ]);
  expect(a.isOk() && b.isOk()).toBe(true);
  expect(fetcher).toHaveBeenCalledOnce();
});

test("REQ-AUTH-06 rejected refresh deletes tokens", async () => {
  const { deps, fetcher, remove } = setup();
  fetcher.mockResolvedValue(new Response(null, { status: 400 }));
  const result = await refreshFlow(deps, { kind: "expired" }, new AbortController().signal);
  expect(result._unsafeUnwrapErr().code).toBe("SESSION_EXPIRED");
  expect(remove).toHaveBeenCalledOnce();
});

test("REQ-AUTH-06 failed identity discovery clears the expired session", async () => {
  const { deps, fetcher, remove } = setup();
  fetcher.mockResolvedValue(new Response(null, { status: 503 }));
  const { tokenEndpoint: _ignored, ...withoutEndpoint } = deps;
  const result = await refreshFlow(
    withoutEndpoint,
    { kind: "expired" },
    new AbortController().signal,
  );
  expect(result._unsafeUnwrapErr().code).toBe("SESSION_EXPIRED");
  expect(remove).toHaveBeenCalledOnce();
});

test.each([{}, { access_token: "invalid", expires_in: 60 }])(
  "REQ-AUTH-06 invalid refresh responses clear the session",
  async (body) => {
    const { deps, fetcher, remove } = setup();
    fetcher.mockResolvedValue(Response.json(body));
    const result = await refreshFlow(deps, { kind: "expired" }, new AbortController().signal);
    expect(result._unsafeUnwrapErr().code).toBe("SESSION_EXPIRED");
    expect(remove).toHaveBeenCalledOnce();
  },
);
