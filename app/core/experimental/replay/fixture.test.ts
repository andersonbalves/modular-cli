import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decodeFixture } from "./fixture.ts";

const minimal = () => ({
  version: 1,
  request: { spec: "@community/demo" },
  clock: ["2026-01-01T00:00:00.000Z"],
  ids: [1],
  effects: [{ effect: "lock.acquire", input: { command: "install" }, response: {} }],
  result: { error: { category: "CONFLICT", code: "OPERATION_IN_PROGRESS" } },
});

const rejection = (raw: unknown) => {
  const decoded = decodeFixture(raw);
  if (decoded.kind !== "invalid") throw new Error("expected a rejection");
  return decoded;
};

describe("REQ-REPLAY-02 fixture decoder", () => {
  test("accepts a complete version 1 fixture", () => {
    expect(decodeFixture(minimal()).kind).toBe("fixture");
  });

  test("rejects an unsupported version at its path", () => {
    expect(rejection({ ...minimal(), version: 2 }).path).toBe("version");
  });

  test.each(["version", "request", "clock", "ids", "effects", "result"])(
    "rejects an incomplete fixture without %s",
    (key) => {
      const raw: Record<string, unknown> = minimal();
      delete raw[key];
      expect(rejection(raw).path).toBe(key);
    },
  );

  test("rejects extra fields at any depth", () => {
    expect(rejection({ ...minimal(), extra: 1 }).reason).toBe("unknown-field");
    const nested = { ...minimal(), request: { spec: "x", cwd: "/tmp" } };
    expect(rejection(nested).reason).toBe("unknown-field");
  });

  test("rejects a missing response", () => {
    const raw = { ...minimal(), effects: [{ effect: "lock.acquire", input: { command: "x" } }] };
    expect(rejection(raw).path).toBe("effects[0].response");
  });

  test("rejects an unknown effect", () => {
    const raw = { ...minimal(), effects: [{ effect: "shell.run", input: {}, response: {} }] };
    expect(rejection(raw).path).toBe("effects[0].effect");
  });

  test.each([
    ["a raw environment", { env: { HOME: "/root" } }],
    ["a token key", { token: "abc" }],
    ["a registry credential", { note: "//r/:_authToken=abcdef" }],
    ["a bearer header", { note: "Bearer abc.def" }],
    ["credentials in a URL", { note: "https://user:hunter2@registry.test/" }],
  ])("rejects %s without echoing the value", (_label, leak) => {
    const raw = {
      ...minimal(),
      effects: [{ effect: "home.readText", input: { path: "a" }, response: { json: leak } }],
    };
    const failure = rejection(raw);
    expect(failure.reason).toBe("credential");
    expect(JSON.stringify(failure)).not.toMatch(/abc|hunter2|\/root/);
  });

  test("never throws on arbitrary input", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        expect(["fixture", "invalid"]).toContain(decodeFixture(value).kind);
      }),
    );
  });
});
