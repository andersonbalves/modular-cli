import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { REDACTED, sanitizeString, sanitizeValue, type SanitizeContext } from "./sanitize.js";

const ctx: SanitizeContext = { homeDir: "/home/ana", secretValues: [] };

const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJl";

describe("REQ-TEL-03 sanitizeString", () => {
  test.each([
    ["email", "falar com ana.silva+x@acme.example.com agora", "falar com [REDACTED] agora"],
    ["bearer token", "chamando com Bearer abc123.def-456_x", "chamando com Bearer [REDACTED]"],
    ["bearer is case-insensitive", "bearer abc123", "bearer [REDACTED]"],
    ["jwt", `token ${jwt} fim`, "token [REDACTED] fim"],
    ["home path", "lendo /home/ana/.modular-cli/config.yaml", "lendo ~/.modular-cli/config.yaml"],
    [
      "url query",
      "GET https://api.acme.test/v1/x?token=abc&y=1 ok",
      "GET https://api.acme.test/v1/x ok",
    ],
    ["url fragment", "ver https://acme.test/docs#secao fim", "ver https://acme.test/docs fim"],
    ["key=value in a message", "senha password=hunter2 usada", "senha password=[REDACTED] usada"],
    ["key: value in a message", 'config api_key: "abc def" ok', "config api_key: [REDACTED] ok"],
  ])("%s", (_name, input, expected) => {
    expect(sanitizeString(input, ctx)).toBe(expected);
  });

  test("replaces secret config values by exact match, longest first", () => {
    const secrets: SanitizeContext = { homeDir: "/home/ana", secretValues: ["abcd", "abcdefgh"] };
    expect(sanitizeString("valor abcdefgh e abcd", secrets)).toBe("valor [REDACTED] e [REDACTED]");
  });

  test("ignores empty secret values and very short ones", () => {
    const secrets: SanitizeContext = { homeDir: "/home/ana", secretValues: ["", "ab"] };
    expect(sanitizeString("ab cd", secrets)).toBe("ab cd");
  });

  test("a home directory of / or empty is never replaced", () => {
    expect(sanitizeString("/usr/bin", { homeDir: "/", secretValues: [] })).toBe("/usr/bin");
    expect(sanitizeString("/usr/bin", { homeDir: "", secretValues: [] })).toBe("/usr/bin");
  });

  test("home path only matches at a path boundary", () => {
    expect(sanitizeString("/home/anabela/x", ctx)).toBe("/home/anabela/x");
    expect(sanitizeString("/home/ana", ctx)).toBe("~");
  });

  test("leaves harmless text alone", () => {
    expect(sanitizeString("addon carregado em 12ms", ctx)).toBe("addon carregado em 12ms");
  });

  test("is idempotent", () => {
    const once = sanitizeString(`Bearer abc ${jwt} ana@acme.test /home/ana/x?y=1`, ctx);
    expect(sanitizeString(once, ctx)).toBe(once);
  });
});

describe("REQ-TEL-03 sanitizeValue", () => {
  test.each([
    "token",
    "accessToken",
    "client_secret",
    "Password",
    "api-key",
    "Authorization",
    "cookie",
  ])("redacts the value of key %s whatever its type", (key) => {
    expect(sanitizeValue({ [key]: 123 }, ctx)).toEqual({ [key]: REDACTED });
    expect(sanitizeValue({ [key]: { nested: "x" } }, ctx)).toEqual({ [key]: REDACTED });
  });

  test("keeps harmless keys and sanitizes their string values", () => {
    expect(sanitizeValue({ path: "/home/ana/x", count: 3, ok: true, none: null }, ctx)).toEqual({
      path: "~/x",
      count: 3,
      ok: true,
      none: null,
    });
  });

  test("walks arrays and nested objects", () => {
    expect(sanitizeValue({ list: ["a@b.co", { deep: "/home/ana" }] }, ctx)).toEqual({
      list: [REDACTED, { deep: "~" }],
    });
  });

  test("turns Error instances into their sanitized message and name", () => {
    expect(sanitizeValue(new TypeError("falhou /home/ana/x"), ctx)).toEqual({
      name: "TypeError",
      message: "falhou ~/x",
    });
  });

  test("survives cycles, getters that throw, bigint, symbols and functions", () => {
    const cyclic: Record<string, unknown> = { a: 1 };
    cyclic["self"] = cyclic;
    const hostile = {
      get boom(): string {
        throw new Error("no");
      },
    };
    expect(() => sanitizeValue(cyclic, ctx)).not.toThrow();
    expect(() => sanitizeValue(hostile, ctx)).not.toThrow();
    expect(sanitizeValue(10n, ctx)).toBe("10");
    expect(sanitizeValue(Symbol("s"), ctx)).toBe(REDACTED);
    expect(sanitizeValue(() => 1, ctx)).toBe(REDACTED);
    expect(sanitizeValue(undefined, ctx)).toBeUndefined();
  });

  test("is total over arbitrary input (property)", () => {
    fc.assert(
      fc.property(
        fc.anything({ withBigInt: true, withDate: true, withMap: true, withSet: true }),
        (input) => {
          expect(() => sanitizeValue(input, ctx)).not.toThrow();
        },
      ),
    );
  });
});

describe("REQ-TEL-03 no pattern survives (property)", () => {
  const word = fc.stringMatching(/^[a-z0-9]{1,12}$/);
  const email = fc
    .tuple(word, word, fc.constantFrom("com", "org", "test"))
    .map(([local, domain, tld]) => `${local}@${domain}.${tld}`);
  const bearer = fc.stringMatching(/^[A-Za-z0-9._~+/-]{8,40}$/);
  const jwtLike = fc
    .tuple(
      fc.stringMatching(/^[A-Za-z0-9_-]{4,20}$/),
      fc.stringMatching(/^[A-Za-z0-9_-]{4,20}$/),
      fc.stringMatching(/^[A-Za-z0-9_-]{4,20}$/),
    )
    .map(([h, p, s]) => `eyJ${h}.${p}.${s}`);
  const noise = fc.stringMatching(/^[ a-z.,:;()-]{0,30}$/);

  test("emails never survive", () => {
    fc.assert(
      fc.property(noise, email, noise, (before, address, after) => {
        expect(sanitizeString(`${before} ${address} ${after}`, ctx)).not.toContain(address);
      }),
    );
  });

  test("bearer tokens never survive", () => {
    fc.assert(
      fc.property(noise, bearer, (before, token) => {
        expect(sanitizeString(`${before} Bearer ${token}`, ctx)).not.toContain(token);
      }),
    );
  });

  test("jwts never survive", () => {
    fc.assert(
      fc.property(noise, jwtLike, (before, token) => {
        expect(sanitizeString(`${before} ${token}`, ctx)).not.toContain(token);
      }),
    );
  });

  test("url query strings never survive", () => {
    fc.assert(
      fc.property(word, word, (name, value) => {
        const out = sanitizeString(`https://h.test/p?${name}=${value}z9`, ctx);
        expect(out).not.toContain("?");
        expect(out).not.toContain(`${value}z9`);
      }),
    );
  });

  test("secret values never survive", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-z0-9]{3,24}$/), noise, (secret, around) => {
        const out = sanitizeString(`${around}${secret}${around}`, {
          homeDir: "/home/ana",
          secretValues: [secret],
        });
        expect(out).not.toContain(secret);
      }),
    );
  });
});
