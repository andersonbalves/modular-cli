import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { sanitizeString, sanitizeValue, type SanitizeContext } from "./sanitize.js";

const ctx: SanitizeContext = { homeDir: "/home/ana", secretValues: [] };

describe("REQ-TEL-03 sanitizeValue", () => {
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
