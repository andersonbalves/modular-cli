import { beforeEach, describe, expect, test, vi } from "vitest";
import { createLifecycleStore } from "../../packages/engine/dist/bootstrap/lifecycle-store.js";
import { homePathsOf } from "@modular-cli/engine";
import consentRefused from "./fixtures/consent-refused.json" with { type: "json" };
import installSuccess from "./fixtures/install-success.json" with { type: "json" };
import registryUnavailable from "./fixtures/registry-unavailable.json" with { type: "json" };
import { replay, type ReplayReport } from "./replay.ts";

/** Any real file, process or network access is recorded and fails. */
const trap = vi.hoisted(() => {
  const touched: string[] = [];
  const module = async (load: () => Promise<Record<string, unknown>>, name: string) => {
    const real = await load();
    const trapped = Object.fromEntries(
      Object.entries(real).map(([key, value]) => [
        key,
        typeof value === "function"
          ? () => {
              touched.push(`${name}.${key}`);
              throw new Error(`real I/O: ${name}.${key}`);
            }
          : value,
      ]),
    );
    return { ...trapped, default: trapped };
  };
  return { touched, module };
});
vi.mock("node:fs", (load) => trap.module(load as never, "fs"));
vi.mock("node:fs/promises", (load) => trap.module(load as never, "fs/promises"));
vi.mock("node:child_process", (load) => trap.module(load as never, "child_process"));
vi.mock("node:net", (load) => trap.module(load as never, "net"));
vi.mock("node:http", (load) => trap.module(load as never, "http"));
vi.mock("node:https", (load) => trap.module(load as never, "https"));

const replayed = (report: ReplayReport) => {
  if (report.kind !== "replayed") throw new Error(`rejected: ${report.path}`);
  return report;
};
const copy = () => structuredClone(installSuccess);

beforeEach(() => {
  trap.touched.length = 0;
  vi.stubGlobal("fetch", () => {
    trap.touched.push("fetch");
    throw new Error("real I/O: fetch");
  });
});

describe("REQ-REPLAY-01 synthetic installation replay", () => {
  test("the traps reach the built engine that the replay runs", async () => {
    const store = createLifecycleStore(homePathsOf("/replay-home"));
    await expect(store.stage()).rejects.toThrow("real I/O");
    expect(trap.touched).not.toEqual([]);
  });

  test.each([
    ["success", installSuccess],
    ["consent refusal", consentRefused],
    ["registry failure", registryUnavailable],
  ])("%s repeats with identical observations and no real I/O", async (_label, fixture) => {
    const first = replayed(await replay(fixture));
    const second = replayed(await replay(structuredClone(fixture)));

    expect(first.comparison).toEqual({ kind: "match" });
    expect(second.observation).toEqual(first.observation);
    expect(trap.touched).toEqual([]);
  });

  test("a changed interaction fails at the first differing field", async () => {
    const fixture = copy();
    fixture.effects[4]!.input = { generation: 1, specs: ["@community/demo@2.0.0"] };

    expect(replayed(await replay(fixture)).comparison).toEqual({
      kind: "divergence",
      index: 4,
      path: "effects[4].input.specs[0]",
    });
  });

  test("a missing response stops the flow at that position without a live fallback", async () => {
    const fixture = copy();
    fixture.effects.splice(2);

    const { comparison, observation } = replayed(await replay(fixture));

    expect(comparison).toEqual({ kind: "divergence", index: 2, path: "effects[2]" });
    expect(observation.result).toEqual({
      error: { category: "INTERNAL", code: "UNEXPECTED_FAILURE" },
    });
    expect(trap.touched).toEqual([]);
  });

  test("an unused interaction is drift", async () => {
    const fixture = copy();
    fixture.effects.push({ effect: "lock.release", input: {}, response: {} });
    const length = installSuccess.effects.length;

    expect(replayed(await replay(fixture)).comparison).toEqual({
      kind: "divergence",
      index: length,
      path: `effects[${length}]`,
    });
  });

  test.each([
    ["clock", "clock[1]"],
    ["ids", "ids[1]"],
  ] as const)("an unused %s value is drift", async (key, path) => {
    const fixture = copy();
    (fixture[key] as unknown[]).push(fixture[key][0]);

    expect(replayed(await replay(fixture)).comparison).toMatchObject({ path });
  });
});

describe("REQ-REPLAY-02 input containment", () => {
  test("an invalid fixture is refused before any effect", async () => {
    const report = await replay({ ...copy(), token: "abc" });

    expect(report).toEqual({ kind: "invalid", path: "$", reason: "credential" });
    expect(trap.touched).toEqual([]);
  });
});
