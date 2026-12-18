import type { StandardSchemaV1 } from "@standard-schema/spec";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decode, decodeSync } from "./decode.js";

const schemaOf = <T>(
  validate: (value: unknown) => StandardSchemaV1.Result<T> | Promise<StandardSchemaV1.Result<T>>,
): StandardSchemaV1<unknown, T> => ({ "~standard": { version: 1, vendor: "test", validate } });

describe("REQ-ERR-07 boundary decoding", () => {
  test("property: never throws for arbitrary inputs and validator behaviors", async () => {
    const behavior = fc.oneof(
      fc.constant(() => ({ value: 1 })),
      fc.constant(() => {
        throw new Error("x");
      }),
      fc.constant(async () => ({ value: 1 })),
      fc.constant(async () => {
        throw new Error("x");
      }),
      fc.array(fc.string()).map((messages) => () => ({
        issues: messages.map((message) => ({ message })),
      })),
      fc.constant(() => undefined),
      fc.constant(() => ({ issues: [{ message: "m", path: [Symbol("s"), 1, { key: 2 }] }] })),
    );
    await fc.assert(
      fc.asyncProperty(behavior, fc.anything(), async (validate, input) => {
        const schema = schemaOf<unknown>(validate as never);
        const sync = decodeSync(schema, input);
        const async = await decode(schema, input);
        expect(typeof sync.isOk()).toBe("boolean");
        expect(typeof async.isOk()).toBe("boolean");
      }),
    );
  });
});
