import type { RenderBlock } from "@modular-cli/ui-core";
import { describe, expectTypeOf, test } from "vitest";
import type { Block } from "./block.js";

describe("REQ-VIS-03 the contract and the renderer read the same vocabulary (type level)", () => {
  test("every Block is a RenderBlock, and the kinds are the same closed list", () => {
    expectTypeOf<Block>().toExtend<RenderBlock>();
    expectTypeOf<Block["kind"]>().toEqualTypeOf<RenderBlock["kind"]>();
  });
});
