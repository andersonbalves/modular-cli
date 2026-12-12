import { expect, test, vi } from "vitest";
import { ok, okAsync } from "@modular-cli/sdk";
import { createAuthBroker } from "./auth-broker.js";

const tokens = {
  schemaVersion: 1 as const,
  accessToken: "token",
  refreshToken: "refresh",
  expiresAt: 100_000,
  scopes: ["openid"],
  claims: { sub: "u", name: "User" },
};
const setup = (granted = true, initial: typeof tokens | null = tokens) => {
  let current = initial;
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("ok"));
  const refresh = vi.fn(async () => {
    current = { ...tokens, accessToken: "new-token" };
    return ok(current);
  });
  const broker = createAuthBroker({
    granted,
    audiences: ["api.example"],
    read: async () => current,
    refresh,
    fetcher,
    signal: new AbortController().signal,
    now: () => 1000,
  });
  return { broker, fetcher, refresh };
};

test("REQ-EXEC-05 sessions, scope checks and denied capabilities", async () => {
  const { broker } = setup();
  expect((await broker.requireSession())._unsafeUnwrap()).toEqual({
    userId: "u",
    userName: "User",
    scopes: ["openid"],
  });
  expect((await broker.requireSession({ scopes: ["admin"] }))._unsafeUnwrapErr().code).toBe(
    "INSUFFICIENT_SCOPES",
  );
  expect((await setup(true, null).broker.getSession())._unsafeUnwrap()).toBeNull();
  expect((await setup(true, null).broker.requireSession())._unsafeUnwrapErr().code).toBe(
    "NO_SESSION",
  );
  expect((await setup(false).broker.getSession())._unsafeUnwrapErr().code).toBe(
    "CAPABILITY_DENIED",
  );
  const denied = setup(false).broker;
  expect((await denied.requireSession())._unsafeUnwrapErr().code).toBe("CAPABILITY_DENIED");
  expect((await denied.withSession(() => okAsync(1)))._unsafeUnwrapErr().code).toBe(
    "CAPABILITY_DENIED",
  );
  expect((await denied.fetch("https://api.example/"))._unsafeUnwrapErr().code).toBe(
    "CAPABILITY_DENIED",
  );
});

test("REQ-EXEC-05 does not send to a non-audience host", async () => {
  const { broker, fetcher } = setup();
  expect((await broker.fetch("https://elsewhere.example/"))._unsafeUnwrapErr().code).toBe(
    "HOST_NOT_ALLOWED",
  );
  expect(fetcher).not.toHaveBeenCalled();
});

test("REQ-AUTH-06 a 401 refreshes and retries only once", async () => {
  const { broker, fetcher, refresh } = setup();
  fetcher
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  expect((await broker.fetch("https://api.example/"))._unsafeUnwrap().status).toBe(401);
  expect(refresh).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect((fetcher.mock.calls[0]![0] as Request).headers.get("authorization")).toBe("Bearer token");
  expect((fetcher.mock.calls[1]![0] as Request).headers.get("authorization")).toBe(
    "Bearer new-token",
  );
  expect((fetcher.mock.calls[0]![0] as Request).redirect).toBe("manual");
});

test("REQ-AUTH-06 an expired session refreshes before an audience request", async () => {
  const { broker, fetcher, refresh } = setup(true, { ...tokens, expiresAt: 0 });
  expect((await broker.fetch("https://api.example/")).isOk()).toBe(true);
  expect(refresh).toHaveBeenCalledWith({ kind: "expired" }, expect.any(AbortSignal));
  expect((fetcher.mock.calls[0]![0] as Request).headers.get("authorization")).toBe(
    "Bearer new-token",
  );
});

test("REQ-AUTH-06 does not refresh again when the refreshed token receives a 401", async () => {
  const { broker, fetcher, refresh } = setup(true, { ...tokens, expiresAt: 0 });
  fetcher.mockResolvedValue(new Response(null, { status: 401 }));
  expect((await broker.fetch("https://api.example/"))._unsafeUnwrap().status).toBe(401);
  expect(refresh).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledOnce();
});
