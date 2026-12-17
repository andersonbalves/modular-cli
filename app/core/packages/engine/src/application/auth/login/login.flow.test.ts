import { expect, test, vi } from "vitest";
import { listenForAuthCallback } from "../../../adapters/outbound/auth/auth-loopback.js";
import { loginFlow, type LoginDependencies } from "./login.flow.js";

const setup = () => {
  const claims = Buffer.from(JSON.stringify({ sub: "u1", name: "User" })).toString("base64url");
  const close = vi.fn(async () => {});
  const write = vi.fn(async () => {});
  const callback = vi.fn(async () => ({
    state: "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE",
    code: "code",
  }));
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({
        authorization_endpoint: "https://issuer.example/authorize",
        token_endpoint: "https://issuer.example/token",
      }),
    )
    .mockResolvedValueOnce(
      Response.json({
        access_token: `header.${claims}.signature`,
        refresh_token: "refresh",
        expires_in: 60,
        scope: "openid",
      }),
    );
  const deps: LoginDependencies = {
    identity: {
      issuer: "https://issuer.example",
      clientId: "cli",
      scopes: ["openid"],
      audiences: [],
      browser: "open",
    },
    randomBytes: () => new Uint8Array(32).fill(1),
    now: () => 1000,
    fetcher,
    listen: async () => ({ redirectUri: "http://127.0.0.1:1234/callback", wait: callback, close }),
    browser: { open: async () => {} },
    withAuthLock: async (operation) => operation(),
    save: write,
  };
  return { deps, close, write, callback, fetcher };
};

test("REQ-AUTH-01 login exchanges code and stores the session", async () => {
  const { deps, close, write } = setup();
  const result = await loginFlow(deps, new AbortController().signal);
  expect(result.isOk()).toBe(true);
  expect(write).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});

test("REQ-AUTH-01 wrong state does not write and closes listener", async () => {
  const { deps, close, write, callback } = setup();
  callback.mockResolvedValue({ state: "wrong", code: "code" });
  const result = await loginFlow(deps, new AbortController().signal);
  expect(result._unsafeUnwrapErr().code).toBe("LOGIN_FAILED");
  expect(write).not.toHaveBeenCalled();
  expect(close).toHaveBeenCalledOnce();
});

test("REQ-AUTH-01 issuer failure is reported", async () => {
  const { deps, fetcher } = setup();
  fetcher.mockReset().mockRejectedValue(new Error("offline"));
  expect((await loginFlow(deps, new AbortController().signal))._unsafeUnwrapErr().code).toBe(
    "IDENTITY_PROVIDER_UNAVAILABLE",
  );
});

test("REQ-AUTH-02 timeout and cancellation close the listener", async () => {
  for (const reason of ["timeout", "cancelled"] as const) {
    const { deps, close, callback } = setup();
    callback.mockRejectedValue(new Error(reason));
    const result = await loginFlow(deps, new AbortController().signal);
    expect(result._unsafeUnwrapErr().code).toBe(
      reason === "timeout" ? "LOGIN_TIMEOUT" : "OPERATION_CANCELLED",
    );
    expect(close).toHaveBeenCalledOnce();
  }
});

test("REQ-AUTH-02 cancellation closes the real callback listener", async () => {
  const { deps } = setup();
  const controller = new AbortController();
  let address = "";
  const result = await loginFlow(
    {
      ...deps,
      listen: async () => {
        const listener = await listenForAuthCallback();
        address = listener.redirectUri;
        return listener;
      },
      browser: {
        open: async () => {
          controller.abort();
        },
      },
    },
    controller.signal,
  );
  expect(result._unsafeUnwrapErr().code).toBe("OPERATION_CANCELLED");
  await expect(fetch(address)).rejects.toThrow();
});
