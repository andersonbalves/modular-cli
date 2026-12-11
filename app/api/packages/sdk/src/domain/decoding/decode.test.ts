import type { StandardSchemaV1 } from "@standard-schema/spec";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decode, decodeSync, formatIssue } from "./decode.js";

const schemaOf = <T>(
  validate: (value: unknown) => StandardSchemaV1.Result<T> | Promise<StandardSchemaV1.Result<T>>,
): StandardSchemaV1<unknown, T> => ({ "~standard": { version: 1, vendor: "test", validate } });

const number = schemaOf<number>((value) =>
  typeof value === "number" ? { value } : { issues: [{ message: "esperado número" }] },
);

describe("REQ-ERR-07 boundary decoding", () => {
  test("Ok with the output", () => {
    expect(decodeSync(number, 3)._unsafeUnwrap()).toBe(3);
  });

  test("issues are formatted as path: message separated by '; '", () => {
    const schema = schemaOf<never>(() => ({
      issues: [
        { message: "obrigatório", path: ["user", "name"] },
        { message: "inválido", path: [{ key: "age" }] },
      ],
    }));
    const error = decodeSync(schema, {})._unsafeUnwrapErr();
    expect(error.category).toBe("VALIDATION");
    expect(error.code).toBe("SCHEMA_VALIDATION_FAILED");
    expect(error.message).toBe("user.name: obrigatório; age: inválido");
    expect(error.hint).toBe("Verifique os parâmetros informados ou execute com --help.");
  });

  test("a root issue has no path prefix", () => {
    expect(formatIssue({ message: "ruim" })).toBe("ruim");
  });

  test("an async schema in the sync decoder is an internal error", () => {
    const schema = schemaOf<number>(async (value) => ({ value: value as number }));
    const error = decodeSync(schema, 1)._unsafeUnwrapErr();
    expect(`${error.category}/${error.code}`).toBe("INTERNAL/ASYNC_SCHEMA_IN_SYNC_PARSE");
  });

  test("a rejecting async schema in the sync decoder does not leak an unhandled rejection", async () => {
    const schema = schemaOf<number>(async () => {
      throw new Error("x");
    });
    expect(decodeSync(schema, 1).isErr()).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  test("a throwing validator is SCHEMA_VALIDATOR_CRASHED with the thrown value as cause", () => {
    const boom = new Error("boom");
    const schema = schemaOf<number>(() => {
      throw boom;
    });
    const error = decodeSync(schema, 1)._unsafeUnwrapErr();
    expect(error.code).toBe("SCHEMA_VALIDATOR_CRASHED");
    expect(error.cause).toBe(boom);
  });

  test("async decoder accepts sync and async schemas and maps rejections", async () => {
    expect((await decode(number, 1))._unsafeUnwrap()).toBe(1);
    const later = schemaOf<number>(async () => ({ issues: [{ message: "não" }] }));
    expect((await decode(later, 1))._unsafeUnwrapErr().code).toBe("SCHEMA_VALIDATION_FAILED");
    const boom = new Error("boom");
    const rejecting = schemaOf<number>(async () => {
      throw boom;
    });
    const error = (await decode(rejecting, 1))._unsafeUnwrapErr();
    expect(error.code).toBe("SCHEMA_VALIDATOR_CRASHED");
    expect(error.cause).toBe(boom);
  });

  test("a malformed validation result is a crash, not an exception", () => {
    const schema = schemaOf<number>(() => null as unknown as StandardSchemaV1.Result<number>);
    expect(decodeSync(schema, 1)._unsafeUnwrapErr().code).toBe("SCHEMA_VALIDATOR_CRASHED");
  });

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
