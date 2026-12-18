import { describe, expect, test } from "vitest";
import {
  DOUBLE_PRESS_MS,
  initialWatchState,
  transition,
  type WatchEvent,
  type WatchState,
} from "./watch-state.js";

const run = (events: readonly WatchEvent[], from: WatchState = initialWatchState) =>
  events.reduce(
    (acc, event) => {
      const step = transition(acc.state, event);
      return { state: step.state, effects: [...acc.effects, step.effect.type] };
    },
    { state: from, effects: [] as string[] },
  );

describe("REQ-WATCH-06 signals", () => {
  test("Ctrl+C while a child runs does not exit and the run then goes idle", () => {
    const result = run([
      { type: "child-started" },
      { type: "sigint", at: 0 },
      { type: "child-exited" },
    ]);
    expect(result.effects).toEqual(["none", "none", "none"]);
    expect(result.state.phase).toBe("idle");
  });

  test("Ctrl+C while idle exits with 0", () => {
    expect(transition(initialWatchState, { type: "sigint", at: 5 }).effect).toEqual({
      type: "exit",
      code: 0,
    });
  });

  test("a second Ctrl+C within the window exits at once, even with a child running", () => {
    const result = run([
      { type: "child-started" },
      { type: "sigint", at: 100 },
      { type: "sigint", at: 100 + DOUBLE_PRESS_MS - 1 },
    ]);
    expect(result.effects.at(-1)).toBe("exit");
  });

  test("a second Ctrl+C after the window is a single press again", () => {
    const first = run([{ type: "child-started" }, { type: "sigint", at: 0 }]);
    expect(transition(first.state, { type: "sigint", at: DOUBLE_PRESS_MS }).effect).toEqual({
      type: "none",
    });
  });

  test("an idle press after an interrupted run exits 0 once the window passed", () => {
    const state = run([
      { type: "child-started" },
      { type: "sigint", at: 0 },
      { type: "child-exited" },
    ]).state;
    expect(transition(state, { type: "sigint", at: 5000 }).effect).toEqual({
      type: "exit",
      code: 0,
    });
  });

  test("a press while stopping cancels the pending restart", () => {
    const stopping = run([{ type: "child-started" }, { type: "restart-due" }]).state;
    const pressed = transition(stopping, { type: "sigint", at: 0 }).state;
    expect(transition(pressed, { type: "child-exited" })).toMatchObject({
      state: { phase: "idle" },
      effect: { type: "none" },
    });
  });
});

describe("REQ-WATCH-03 and REQ-WATCH-04 restart and failure", () => {
  test("a due restart while running stops the child and starts a new one once it ended", () => {
    const stop = transition({ phase: "running", restartAfterStop: false }, { type: "restart-due" });
    expect(stop.effect).toEqual({ type: "stop-child" });
    expect(stop.state.phase).toBe("stopping");
    expect(transition(stop.state, { type: "child-exited" })).toMatchObject({
      state: { phase: "running" },
      effect: { type: "start-child" },
    });
  });

  test("a due restart while idle starts a child", () => {
    expect(transition(initialWatchState, { type: "restart-due" })).toMatchObject({
      state: { phase: "running" },
      effect: { type: "start-child" },
    });
  });

  test("a second due restart while stopping does not stop the child again", () => {
    const stopping: WatchState = { phase: "stopping", restartAfterStop: true };
    expect(transition(stopping, { type: "restart-due" }).effect).toEqual({ type: "none" });
  });

  test("a child that ends by itself leaves the supervisor waiting, whatever the outcome", () => {
    expect(
      transition({ phase: "running", restartAfterStop: false }, { type: "child-exited" }).state
        .phase,
    ).toBe("idle");
  });
});
