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
