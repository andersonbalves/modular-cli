import { describe, expect, it } from "vitest";
import { exampleTypeErrors } from "./examples.ts";

describe("REQ-GUIDE-02 exampleTypeErrors", () => {
  it("names each example file with a type error, once, in order", () => {
    const output = [
      "examples/components/select-list.tsx(4,7): error TS2322: Type 'number' is not assignable.",
      "examples/components/select-list.tsx(9,1): error TS2304: Cannot find name 'x'.",
      "examples/components/badge.tsx(2,10): error TS2305: Module has no exported member 'Nope'.",
    ].join("\n");
    expect(exampleTypeErrors(output)).toEqual(["badge.tsx", "select-list.tsx"]);
    expect(exampleTypeErrors("components/badge.tsx(6,12): error TS2322: x")).toEqual(["badge.tsx"]);
  });

  it("names SDK and functional programming examples with their folder", () => {
    const output = [
      "examples/sdk/comandos.ts(4,7): error TS2322: Type 'number' is not assignable.",
      "fp/result.ts(1,1): error TS2304: Cannot find name 'x'.",
    ].join("\n");
    expect(exampleTypeErrors(output)).toEqual(["fp/result.ts", "sdk/comandos.ts"]);
  });

  it("finds nothing in clean or unrelated output", () => {
    expect(exampleTypeErrors("")).toEqual([]);
    expect(exampleTypeErrors("node_modules/x.d.ts(1,1): error TS1: y")).toEqual([]);
  });
});
