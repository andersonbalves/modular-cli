import fc from "fast-check";
import { expect, test } from "vitest";
import { authorizationForAudience } from "./audience.js";

test("REQ-EXEC-05 never supplies a token to a non-audience host", () => {
  fc.assert(
    fc.property(fc.domain(), fc.domain(), (allowed, target) => {
      fc.pre(allowed.toLowerCase() !== target.toLowerCase());
      expect(
        authorizationForAudience(`https://${target}/path`, [allowed.toLowerCase()], "secret"),
      ).toBeNull();
    }),
  );
});

test("REQ-EXEC-05 matches the normalized host including a non-default port", () => {
  expect(authorizationForAudience("https://EXAMPLE.com:443/path", ["example.com"], "secret")).toBe(
    "Bearer secret",
  );
  expect(
    authorizationForAudience("http://localhost:58086/path", ["localhost:58086"], "secret"),
  ).toBe("Bearer secret");
  expect(
    authorizationForAudience("http://localhost:8087/path", ["localhost:58086"], "secret"),
  ).toBeNull();
  expect(authorizationForAudience("not a URL", ["localhost"], "secret")).toBeNull();
});
