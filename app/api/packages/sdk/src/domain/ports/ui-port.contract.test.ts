import { describe, expectTypeOf, test } from "vitest";
import type { Block, BLOCK_KINDS } from "../presentation/block.js";
import type { HeadlessOutput, JsonValue } from "../execution/headless-output.js";
import type { AddonContext } from "./addon-context.js";
import type { HeadlessContext } from "./headless-context.js";
import type { ProgressHandle, SpinnerHandle, UiPort } from "./ui-port.js";

describe("REQ-PORT-01 headless context (type level)", () => {
  test("HeadlessContext is the AddonContext plus ui, nothing else", () => {
    expectTypeOf<HeadlessContext>().toExtend<AddonContext>();
    expectTypeOf<Exclude<keyof HeadlessContext, keyof AddonContext>>().toEqualTypeOf<"ui">();
    expectTypeOf<HeadlessContext["ui"]>().toEqualTypeOf<UiPort>();
  });

  test("AddonContext itself has no ui", () => {
    expectTypeOf<keyof AddonContext>().not.toExtend<"ui">();
  });
});

describe("REQ-PORT-10 UI port (type level)", () => {
  test("every method returns synchronously and never a Result", () => {
    expectTypeOf<keyof UiPort>().toEqualTypeOf<"spinner" | "progress">();
    expectTypeOf<ReturnType<UiPort["spinner"]>>().toEqualTypeOf<SpinnerHandle>();
    expectTypeOf<ReturnType<UiPort["progress"]>>().toEqualTypeOf<ProgressHandle>();
    expectTypeOf<keyof SpinnerHandle>().toEqualTypeOf<"update" | "succeed" | "fail" | "stop">();
    expectTypeOf<keyof ProgressHandle>().toEqualTypeOf<"advance" | "set" | "done" | "fail">();
    expectTypeOf<ReturnType<SpinnerHandle["update"]>>().toEqualTypeOf<void>();
    expectTypeOf<ReturnType<SpinnerHandle["succeed"]>>().toEqualTypeOf<void>();
    expectTypeOf<ReturnType<ProgressHandle["advance"]>>().toEqualTypeOf<void>();
    expectTypeOf<ReturnType<ProgressHandle["done"]>>().toEqualTypeOf<void>();
  });

  test("progress takes a total and an optional label", () => {
    expectTypeOf<Parameters<UiPort["progress"]>[0]>().toEqualTypeOf<{
      readonly total: number;
      readonly label?: string;
    }>();
  });
});

describe("REQ-ADDON-05 headless output (type level)", () => {
  test("HeadlessOutput is data plus optional blocks; message and table are gone", () => {
    expectTypeOf<keyof HeadlessOutput>().toEqualTypeOf<"data" | "blocks">();
    expectTypeOf<HeadlessOutput["data"]>().toEqualTypeOf<JsonValue>();
    expectTypeOf<HeadlessOutput["blocks"]>().toEqualTypeOf<readonly Block[] | undefined>();
    expectTypeOf<HeadlessOutput>().not.toHaveProperty("message");
    expectTypeOf<HeadlessOutput>().not.toHaveProperty("table");
  });

  test("the block kinds are the closed vocabulary", () => {
    expectTypeOf<Block["kind"]>().toEqualTypeOf<
      "status" | "text" | "table" | "tree" | "keyValue" | "section" | "list" | "code"
    >();
    expectTypeOf<(typeof BLOCK_KINDS)[number]>().toEqualTypeOf<Block["kind"]>();
  });
});
