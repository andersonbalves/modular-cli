import { describe, expect, test } from "vitest";
import {
  decodeMatrix,
  judgeArtifact,
  judgePair,
  summarize,
  type Matrix,
} from "../scripts/compat-matrix.ts";

const pin = { name: "@modular-cli/sdk", version: "1.0.0", integrity: "sha512-a" };
const matrix: Matrix = {
  artifacts: {
    sdk: pin,
    "tui-components": { ...pin, name: "@modular-cli/tui-components" },
    host: { ...pin, name: "@modular-cli/cli" },
    addon: { ...pin, name: "@modular-cli/addon-skills" },
  },
  pairs: [{ direction: "current-host/previous-addon", host: "host", addon: "addon" }],
  probe: ["list", "skill", "--json"],
  unsupported: [],
};
const published = { versions: { "1.0.0": { dist: { integrity: "sha512-a" } } } };

describe("REQ-TKIT-09 pinned artifacts", () => {
  test("REQ-TKIT-09 the pinned release with the pinned integrity is available", () => {
    expect(judgeArtifact(pin, published)).toBe("available");
  });

  test.each([
    ["the registry did not answer", undefined, "unreachable"],
    ["the version was never published", { versions: {} }, "missing"],
    [
      "the version was published again with other bytes",
      { versions: { "1.0.0": { dist: { integrity: "sha512-b" } } } },
      "mismatched",
    ],
  ] as const)("REQ-TKIT-09 when %s the artifact is %s", (_when, packument, status) => {
    expect(judgeArtifact(pin, packument)).toBe(status);
  });
});

describe("REQ-TKIT-09 pairing results", () => {
  const all = { sdk: "available", "tui-components": "available", host: "available" } as const;

  test("REQ-TKIT-09 a missing artifact is incomplete and the pair is never executed", () => {
    expect(judgePair(matrix.pairs[0]!, { ...all, addon: "missing" }, undefined)).toBe("incomplete");
    expect(judgePair(matrix.pairs[0]!, { ...all, addon: "missing" }, true)).toBe("incomplete");
  });

  test("REQ-TKIT-09 an executed pair passes or fails by its execution", () => {
    const artifacts = { ...all, addon: "available" } as const;
    expect(judgePair(matrix.pairs[0]!, artifacts, true)).toBe("passed");
    expect(judgePair(matrix.pairs[0]!, artifacts, false)).toBe("failed");
    expect(judgePair(matrix.pairs[0]!, artifacts, undefined)).toBe("incomplete");
  });

  test("REQ-TKIT-09 the matrix passes only when every pair passed and every artifact exists", () => {
    const artifacts = { ...all, addon: "available" } as const;
    expect(summarize(artifacts, ["passed", "passed"])).toBe("passed");
    expect(summarize(artifacts, ["passed", "incomplete"])).toBe("incomplete");
    expect(summarize(artifacts, ["incomplete", "failed"])).toBe("failed");
    expect(summarize({ ...artifacts, sdk: "missing" }, ["passed"])).toBe("incomplete");
    expect(summarize(artifacts, [])).toBe("incomplete");
  });
});

describe("REQ-TKIT-09 matrix file", () => {
  test("REQ-TKIT-09 a well formed matrix is accepted", () => {
    expect(decodeMatrix(matrix)).toEqual(matrix);
  });

  test.each([
    ["a range instead of a version", { version: "^1.0.0" }],
    ["a dist-tag instead of a version", { version: "dev" }],
    ["a workspace link", { version: "workspace:*" }],
    ["no integrity", { integrity: "" }],
  ])("REQ-TKIT-09 a pin with %s is rejected", (_label, change) => {
    const broken = { ...matrix, artifacts: { ...matrix.artifacts, sdk: { ...pin, ...change } } };
    expect(() => decodeMatrix(broken)).toThrow(/sdk/);
  });

  test("REQ-TKIT-09 a pair naming an unpinned artifact is rejected", () => {
    const broken = { ...matrix, pairs: [{ direction: "x", host: "host", addon: "other" }] };
    expect(() => decodeMatrix(broken)).toThrow(/other/);
  });
});
