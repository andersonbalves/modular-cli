import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { checkSecretsMode, decodeSecrets } from "./decode-secrets.js";

const FILE = "/h/state/secrets.json";

describe("REQ-HOME-05 decodeSecrets", () => {
  test("an absent file has no secrets", () => {
    expect(decodeSecrets(undefined, FILE)).toEqual({ secrets: {}, warnings: [] });
  });

  test("decodes secrets per addon and drops non-scalar values", () => {
    const decoded = decodeSecrets(
      JSON.stringify({
        schemaVersion: 1,
        addons: { skills: { token: "t", n: 1, b: true, o: {} } },
      }),
      FILE,
    );
    expect(decoded.secrets).toEqual({ skills: { token: "t", n: 1, b: true } });
  });

  test("ignores a malformed addon section with a warning", () => {
    const decoded = decodeSecrets(JSON.stringify({ addons: { a: 1, b: { k: "v" } } }), FILE);
    expect(decoded.secrets).toEqual({ b: { k: "v" } });
    expect(decoded.warnings.map((w) => w.code)).toEqual(["SECRETS_INVALID_ENTRY"]);
  });

  test.each([["{"], ["[]"], ['{"addons":3}']])("warns for unusable content %s", (text) => {
    const decoded = decodeSecrets(text, FILE);
    expect(decoded.secrets).toEqual({});
    expect(decoded.warnings.map((w) => w.code)).toEqual(["SECRETS_UNPARSEABLE"]);
  });

  test("never throws on arbitrary input (property)", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), (text) => {
        expect(decodeSecrets(text, FILE).secrets).toBeTypeOf("object");
      }),
    );
  });
});

describe("REQ-HOME-05 checkSecretsMode", () => {
  test("warns naming the file and the expected mode when others can read", () => {
    const found = checkSecretsMode(0o100644, FILE, "linux");
    expect(found?.code).toBe("SECRETS_MODE");
    expect(found?.message).toContain(FILE);
    expect(found?.message).toContain("644");
    expect(found?.message).toContain("600");
  });

  test("accepts owner-only files and skips the check on Windows", () => {
    expect(checkSecretsMode(0o100600, FILE, "linux")).toBeUndefined();
    expect(checkSecretsMode(0o100644, FILE, "win32")).toBeUndefined();
  });
});
