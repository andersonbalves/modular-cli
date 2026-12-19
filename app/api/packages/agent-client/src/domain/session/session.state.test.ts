import { describe, expect, test } from "vitest";
import {
  answered,
  autoCancelsPermissions,
  cancelAll,
  emptyQueue,
  enqueue,
  nextPhase,
  visible,
  type SessionEvent,
  type SessionPhase,
} from "./session.state.js";

const run = (events: readonly SessionEvent[], from: SessionPhase = "starting") =>
  events.reduce(
    (acc, event) => {
      const step = nextPhase(acc.phase, event);
      return { phase: step.phase, effects: [...acc.effects, ...step.effects] };
    },
    { phase: from, effects: [] as string[] },
  );

describe("REQ-AGENT-06..08 session phases", () => {
  test("starts, may authenticate, then is ready", () => {
    expect(run([{ type: "initialized", authRequired: false }]).phase).toBe("ready");
    const auth = run([{ type: "initialized", authRequired: true }]);
    expect(auth.phase).toBe("authenticating");
    expect(run([{ type: "authFailed" }], "authenticating").phase).toBe("authenticating");
    expect(run([{ type: "authenticated" }], "authenticating").phase).toBe("ready");
  });

  test("submit sends the prompt and starts a turn; the turn ends back to ready", () => {
    const result = run([{ type: "submit" }, { type: "turnEnded" }], "ready");
    expect(result).toEqual({ phase: "ready", effects: ["sendPrompt"] });
  });

  test("submit during a turn is blocked unless the agent accepts mid-turn prompts", () => {
    expect(run([{ type: "submit" }], "turn")).toEqual({ phase: "turn", effects: [] });
    expect(run([{ type: "submit", midTurn: true }], "turn")).toEqual({
      phase: "turn",
      effects: ["sendPrompt"],
    });
  });

  test("interrupt cancels once and answers pending permissions as cancelled", () => {
    const result = run(
      [{ type: "interrupt" }, { type: "interrupt" }, { type: "turnEnded" }],
      "turn",
    );
    expect(result).toEqual({ phase: "ready", effects: ["sendCancel", "cancelPermissions"] });
  });

  test("interrupt while idle does nothing", () => {
    expect(run([{ type: "interrupt" }], "ready")).toEqual({ phase: "ready", effects: [] });
  });

  test("exit is final", () => {
    expect(run([{ type: "exited" }, { type: "submit" }], "ready").phase).toBe("exited");
  });

  test("permission requests after a cancel are answered without being shown", () => {
    expect(autoCancelsPermissions("cancelling")).toBe(true);
    expect(autoCancelsPermissions("turn")).toBe(false);
  });
});

describe("REQ-AGENT-08 permission queue", () => {
  test("only the oldest request is visible, in arrival order", () => {
    let queue = enqueue(enqueue(emptyQueue<string>(), "a"), "b");
    expect(visible(queue)).toBe("a");
    queue = answered(queue);
    expect(visible(queue)).toBe("b");
    expect(visible(answered(queue))).toBeUndefined();
  });

  test("cancelAll empties the queue and returns every request", () => {
    const { queue, cancelled } = cancelAll(enqueue(enqueue(emptyQueue<string>(), "a"), "b"));
    expect(queue).toEqual([]);
    expect(cancelled).toEqual(["a", "b"]);
  });
});
