import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, test } from "vitest";

const schema = JSON.parse(
  readFileSync(join(import.meta.dirname, "..", "schemas", "envelope.v1.json"), "utf8"),
) as object;
const validate = new Ajv2020({ strict: true, allowUnionTypes: true }).compile(schema);

describe("envelope properties", () => {
  test("the schema rejects malformed documents", () => {
    expect(validate({ schemaVersion: 2, ok: true, data: 1 })).toBe(false);
    expect(validate({ schemaVersion: 1, ok: false, error: { category: "X" } })).toBe(false);
    expect(validate({ schemaVersion: 1, ok: true })).toBe(false);
  });
});
