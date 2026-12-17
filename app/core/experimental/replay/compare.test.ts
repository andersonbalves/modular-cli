import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { compare, type Observation } from "./compare.ts";

const observation: Observation = {
  effects: [
    { effect: "npm.view", input: { name: "a", selector: "latest" } },
    { effect: "npm.install", input: { generation: 1, specs: ["a@1.0.0"] } },
  ],
  result: { ok: { version: "1.0.0" } },
};
const [view, install] = observation.effects as [
  Observation["effects"][number],
  Observation["effects"][number],
];

describe("REQ-REPLAY-01 trace comparison", () => {
  test("matches equal observations regardless of key order", () => {
    const reordered = {
      result: { ok: { version: "1.0.0" } },
      effects: [{ input: { selector: "latest", name: "a" }, effect: "npm.view" }, install],
    };
    expect(compare(observation, reordered)).toEqual({ kind: "match" });
  });

  test.each([
    ["a reordered effect", { ...observation, effects: [install, view] }, 0, "effects[0].effect"],
    ["an unused effect", { ...observation, effects: [view] }, 1, "effects[1]"],
    ["an unexpected effect", { ...observation, effects: [view, install, view] }, 2, "effects[2]"],
    [
      "a changed input",
      { ...observation, effects: [view, { ...install, input: { generation: 2, specs: [] } }] },
      1,
      "effects[1].input.generation",
    ],
    [
      "a changed result",
      { ...observation, result: { ok: { version: "2" } } },
      2,
      "result.ok.version",
    ],
  ])("reports the first difference for %s", (_label, observed, index, path) => {
    expect(compare(observation, observed)).toEqual({ kind: "divergence", index, path });
  });

  test("never echoes a data-derived key or value in the path", () => {
    const expected = { effects: [], result: { "s3cr3t key/with value": 1 } };
    const observed = { effects: [], result: { "s3cr3t key/with value": 2 } };
    expect(compare(expected, observed)).toEqual({
      kind: "divergence",
      index: 0,
      path: "result.[key]",
    });
  });

  test("any observation matches itself", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ effect: fc.string(), input: fc.jsonValue() })),
        (effects) => {
          const same = { effects, result: null };
          expect(compare(same, structuredClone(same))).toEqual({ kind: "match" });
        },
      ),
    );
  });
});
