import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import fc from "fast-check";
import { err, ok } from "neverthrow";
import { describe, expect, test } from "vitest";
import { ERROR_CATEGORIES } from "../src/domain/errors/categories.js";
import type { CliError } from "../src/domain/errors/cli-error.js";
import { toEnvelope } from "../src/domain/errors/envelope.js";
import type { HeadlessOutput } from "../src/domain/execution/headless-output.js";

const schema = JSON.parse(
  readFileSync(join(import.meta.dirname, "..", "schemas", "envelope.v1.json"), "utf8"),
) as object;
const validate = new Ajv2020({ strict: true, allowUnionTypes: true }).compile(schema);

const errorArb: fc.Arbitrary<CliError> = fc
  .record({
    category: fc.constantFrom(...ERROR_CATEGORIES),
    message: fc.string(),
    hint: fc.option(fc.string(), { nil: undefined }),
    details: fc.option(
      fc.dictionary(
        fc.string({ minLength: 1 }).filter((key) => key !== "__proto__"),
        fc.oneof(fc.string(), fc.double(), fc.boolean(), fc.constant(null), fc.array(fc.string())),
      ),
      { nil: undefined },
    ),
    cause: fc.anything(),
  })
  .map(
    ({ category, message, hint, details, cause }) =>
      ({
        _tag: "CliError",
        category,
        code: "SOME_CODE",
        message,
        recoverable: true,
        ...(hint === undefined ? {} : { hint }),
        ...(details === undefined ? {} : { details }),
        cause,
      }) as unknown as CliError,
  );

const outputArb: fc.Arbitrary<HeadlessOutput> = fc.record(
  { data: fc.jsonValue() as fc.Arbitrary<HeadlessOutput["data"]>, message: fc.string() },
  { requiredKeys: ["data"] },
);

describe("envelope properties", () => {
  test("every generated envelope validates against the published schema and round-trips JSON", () => {
    fc.assert(
      fc.property(
        fc.oneof(
          outputArb.map((output) => ok(output)),
          errorArb.map((error) => err(error)),
        ),
        fc.stringMatching(/^[a-z][a-z0-9-]{0,10}$/),
        (outcome, source) => {
          const envelope = toEnvelope(outcome as never, source);
          expect(validate(envelope), JSON.stringify(validate.errors)).toBe(true);
          const text = JSON.stringify(envelope);
          expect(JSON.stringify(JSON.parse(text))).toBe(text);
          expect(text).not.toContain('"recoverable"');
          expect(text).not.toContain('"cause"');
        },
      ),
    );
  });

  test("the schema rejects malformed documents", () => {
    expect(validate({ schemaVersion: 2, ok: true, data: 1 })).toBe(false);
    expect(validate({ schemaVersion: 1, ok: false, error: { category: "X" } })).toBe(false);
    expect(validate({ schemaVersion: 1, ok: true })).toBe(false);
  });
});
