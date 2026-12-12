import { describe, expect, test } from "vitest";
import { okAsync } from "@modular-cli/sdk";
import { createAuthUnavailable } from "./auth-unavailable.js";

const calls = (auth: ReturnType<typeof createAuthUnavailable>) => [
  auth.getSession(),
  auth.requireSession({ scopes: ["x"] }),
  auth.withSession(() => okAsync(1)),
  auth.fetch("https://x.test"),
];

describe("REQ-EXEC-05 auth before the broker", () => {
  test("without the auth permission every method is CAPABILITY_DENIED and audited", async () => {
    let denied = 0;
    const auth = createAuthUnavailable(false, () => (denied += 1));
    for (const call of calls(auth)) {
      const error = (await call)._unsafeUnwrapErr();
      expect(error.category).toBe("AUTH");
      expect(error.code).toBe("CAPABILITY_DENIED");
    }
    expect(denied).toBe(4);
  });

  test("with the auth permission every method is NO_SESSION with the login hint", async () => {
    let denied = 0;
    const auth = createAuthUnavailable(true, () => (denied += 1));
    for (const call of calls(auth)) {
      const error = (await call)._unsafeUnwrapErr();
      expect(error.code).toBe("NO_SESSION");
      expect(error.hint).toContain("modular-cli login");
    }
    expect(denied).toBe(0);
  });

  test("the audit callback is optional", async () => {
    expect((await createAuthUnavailable(false).getSession())._unsafeUnwrapErr().code).toBe(
      "CAPABILITY_DENIED",
    );
  });
});
