import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { DOUBLE_PRESS_MS, initialWatchState, transition, type WatchEvent } from "./watch-state.js";

const event = fc.oneof(
  fc.constant<WatchEvent>({ type: "child-started" }),
  fc.constant<WatchEvent>({ type: "child-exited" }),
  fc.constant<WatchEvent>({ type: "restart-due" }),
  fc.integer({ min: 0, max: 5000 }).map<WatchEvent>((at) => ({ type: "sigint", at })),
);

const PHASES = ["running", "idle", "stopping"];

describe("REQ-WATCH-06 state machine properties", () => {
  test("every sequence ends in a defined phase", () => {
    fc.assert(
      fc.property(fc.array(event, { maxLength: 60 }), (events) => {
        let state = initialWatchState;
        for (const e of events) state = transition(state, e).state;
        expect(PHASES).toContain(state.phase);
      }),
    );
  });

  test("a single press never exits while a child runs or stops", () => {
    fc.assert(
      fc.property(fc.array(event, { maxLength: 60 }), (events) => {
        let state = initialWatchState;
        for (const e of events) {
          const before = state;
          const step = transition(state, e);
          state = step.state;
          if (step.effect.type !== "exit" || e.type !== "sigint") continue;
          const doublePress =
            before.lastSigintAt !== undefined && e.at - before.lastSigintAt < DOUBLE_PRESS_MS;
          if (before.phase !== "idle") expect(doublePress).toBe(true);
        }
      }),
    );
  });

  test("an exit with 0 only comes from idle", () => {
    fc.assert(
      fc.property(fc.array(event, { maxLength: 60 }), (events) => {
        let state = initialWatchState;
        for (const e of events) {
          const step = transition(state, e);
          if (step.effect.type === "exit" && step.effect.code === 0)
            expect(state.phase).toBe("idle");
          state = step.state;
        }
      }),
    );
  });

  test("a start effect is always followed by the running phase", () => {
    fc.assert(
      fc.property(fc.array(event, { maxLength: 60 }), (events) => {
        let state = initialWatchState;
        for (const e of events) {
          const step = transition(state, e);
          if (step.effect.type === "start-child") expect(step.state.phase).toBe("running");
          state = step.state;
        }
      }),
    );
  });
});
