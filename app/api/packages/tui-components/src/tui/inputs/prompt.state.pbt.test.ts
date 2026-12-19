import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { initialPromptState, promptReducer, type PromptAction } from "./prompt.state.js";

const action: fc.Arbitrary<PromptAction> = fc.oneof(
  fc.record({ type: fc.constant("insert" as const), text: fc.string({ maxLength: 6 }) }),
  fc.constantFrom<PromptAction>(
    { type: "newline" },
    { type: "backspace" },
    { type: "delete" },
    { type: "left" },
    { type: "right" },
    { type: "home" },
    { type: "end" },
    { type: "up" },
    { type: "down" },
  ),
);

describe("REQ-TUI-11 prompt reducer (property)", () => {
  test("the cursor stays in bounds for any action sequence", () => {
    fc.assert(
      fc.property(fc.array(action, { maxLength: 40 }), (actions) => {
        let state = initialPromptState();
        for (const step of actions) {
          state = promptReducer(state, step);
          expect(state.cursor).toBeGreaterThanOrEqual(0);
          expect(state.cursor).toBeLessThanOrEqual([...state.value].length);
        }
      }),
    );
  });

  test("without history the text is the inserted characters minus the deleted ones", () => {
    const edits = fc.array(
      fc.oneof(
        fc.record({
          type: fc.constant("insert" as const),
          text: fc.stringMatching(/^[a-z ]{0,4}$/),
        }),
        fc.constantFrom<PromptAction>(
          { type: "backspace" },
          { type: "delete" },
          { type: "left" },
          { type: "right" },
        ),
      ),
      { maxLength: 40 },
    );
    fc.assert(
      fc.property(edits, (steps) => {
        let state = initialPromptState();
        const model = { chars: [] as string[], cursor: 0 };
        for (const step of steps) {
          state = promptReducer(state, step);
          if (step.type === "insert") {
            model.chars.splice(model.cursor, 0, ...step.text);
            model.cursor += step.text.length;
          } else if (step.type === "backspace" && model.cursor > 0) {
            model.chars.splice(model.cursor - 1, 1);
            model.cursor -= 1;
          } else if (step.type === "delete" && model.cursor < model.chars.length) {
            model.chars.splice(model.cursor, 1);
          } else if (step.type === "left") model.cursor = Math.max(0, model.cursor - 1);
          else if (step.type === "right")
            model.cursor = Math.min(model.chars.length, model.cursor + 1);
        }
        expect(state.value).toBe(model.chars.join(""));
        expect(state.cursor).toBe(model.cursor);
      }),
    );
  });
});
