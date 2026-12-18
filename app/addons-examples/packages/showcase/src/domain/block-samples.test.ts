import { BLOCK_KINDS, decodeBlocks } from "@modular-cli/sdk";
import { describe, expect, test } from "vitest";
import { BLOCK_ENTRIES } from "./catalog.js";
import { BLOCK_SAMPLES } from "./block-samples.js";

describe("BLOCK_SAMPLES", () => {
  test("REQ-SHOW-07 has samples for every block kind, and only that kind at the top level", () => {
    for (const kind of BLOCK_KINDS) {
      const samples = BLOCK_SAMPLES[kind];
      expect(samples.length, kind).toBeGreaterThan(0);
      expect(
        samples.every((block) => block.kind === kind),
        kind,
      ).toBe(true);
    }
  });

  test("REQ-SHOW-03 the catalog lists exactly the demonstrated kinds", () => {
    expect(BLOCK_ENTRIES.map(({ title }) => title)).toEqual(Object.keys(BLOCK_SAMPLES));
    expect(Object.keys(BLOCK_SAMPLES)).toEqual([...BLOCK_KINDS]);
  });

  test("REQ-SHOW-07 every sample is a valid block", () => {
    for (const kind of BLOCK_KINDS) {
      expect(decodeBlocks(BLOCK_SAMPLES[kind], "showcase").isOk(), kind).toBe(true);
    }
  });
});
