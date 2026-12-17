import { describe, expect, test } from "vitest";
import {
  createAuthFake,
  httpTransportFailure,
  type AuthFakeOptions,
  type RecordedRequest,
} from "./auth-fake.js";

const session = { userId: "u1", userName: "Ana", scopes: ["read"] };
const fake = (over: Partial<AuthFakeOptions> = {}, requests: RecordedRequest[] = []) =>
  createAuthFake({ granted: true, session, http: undefined, ...over }, requests);

describe("REQ-PORT-02/08/09 auth fake", () => {
  test("denies everything without the auth grant", async () => {
    const auth = fake({ granted: false });
    expect((await auth.getSession())._unsafeUnwrapErr().code).toContain("CAPABILITY");
    expect((await auth.requireSession()).isErr()).toBe(true);
  });

  test("fails without a session and on missing scopes", async () => {
    expect((await fake({ session: null }).getSession())._unsafeUnwrap()).toBeNull();
    expect((await fake({ session: null }).requireSession()).isErr()).toBe(true);
    expect((await fake().requireSession({ scopes: ["write"] })).isErr()).toBe(true);
    expect((await fake().requireSession({ scopes: ["read"] }))._unsafeUnwrap()).toEqual(session);
  });

  test("records the request and returns the handler response", async () => {
    const requests: RecordedRequest[] = [];
    const auth = fake({ http: () => new Response("ok") }, requests);
    const response = await auth.fetch("https://api.test/x", {
      method: "post",
      headers: { "X-A": "1" },
      body: "b",
    });
    expect(await response._unsafeUnwrap().text()).toBe("ok");
    expect(requests).toEqual([
      { url: "https://api.test/x", method: "POST", headers: { "x-a": "1" }, body: "b" },
    ]);
  });

  test.each([
    ["no handler", undefined],
    ["a transport failure", () => httpTransportFailure("dns")],
    [
      "a throwing handler",
      () => {
        throw new Error("boom");
      },
    ],
  ])("reports a request failure for %s", async (_name, http) => {
    const result = await fake({ http }).fetch("https://api.test/x");
    expect(result._unsafeUnwrapErr().category).toBe("NETWORK");
  });
});
