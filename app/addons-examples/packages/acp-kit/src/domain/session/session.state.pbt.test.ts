import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { nextPhase, type SessionEvent, type SessionPhase } from "./session.state.js";

const event = fc.oneof(
  fc.constantFrom<SessionEvent>(
    { type: "initialized", authRequired: false },
    { type: "initialized", authRequired: true },
    { type: "authenticated" },
    { type: "authFailed" },
    { type: "submit" },
    { type: "submit", midTurn: true },
    { type: "interrupt" },
    { type: "turnEnded" },
    { type: "exited" },
  ),
);

describe("REQ-AGENT-07 session phases (property)", () => {
  test("session/cancel is sent at most once per turn", () => {
    fc.assert(
      fc.property(fc.array(event, { maxLength: 40 }), (events) => {
        let phase: SessionPhase = "ready";
        let cancelsThisTurn = 0;
        for (const step of events) {
          const next = nextPhase(phase, step);
          if (next.phase === "turn" && phase !== "turn") cancelsThisTurn = 0;
          cancelsThisTurn += next.effects.filter((effect) => effect === "sendCancel").length;
          expect(cancelsThisTurn).toBeLessThanOrEqual(1);
          phase = next.phase;
        }
      }),
    );
  });

  test("exited never leaves", () => {
    fc.assert(
      fc.property(fc.array(event, { maxLength: 20 }), (events) => {
        for (const step of events) {
          const next = nextPhase("exited", step);
          expect(next).toEqual({ phase: "exited", effects: [] });
        }
      }),
    );
  });
});
