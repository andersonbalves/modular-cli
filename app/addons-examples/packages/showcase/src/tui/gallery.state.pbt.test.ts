import fc from "fast-check";
import { describe, test } from "vitest";
import {
  initialGalleryState,
  reduceGallery,
  type GalleryKey,
  type GalleryState,
} from "./gallery.state.js";

const keys = fc.oneof<fc.Arbitrary<GalleryKey>[]>(
  fc.constantFrom<GalleryKey>({ name: "up" }, { name: "down" }, { name: "enter" }, { name: "esc" }),
  fc
    .constantFrom("j", "k", "t", "c", "w", "?", "x")
    .map((char): GalleryKey => ({ name: "char", char })),
);

const run = (count: number, sequence: readonly GalleryKey[]): GalleryState[] => {
  const states = [initialGalleryState(count)];
  for (const key of sequence) states.push(reduceGallery(states.at(-1)!, key).state);
  return states;
};

describe("reduceGallery", () => {
  test("REQ-SHOW-04 the selection stays within bounds for any key sequence", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 20 }),
        fc.array(keys, { maxLength: 60 }),
        (count, seq) => run(count, seq).every(({ selected }) => selected >= 0 && selected < count),
      ),
    );
  });

  test("REQ-SHOW-05 the controls never change on a step that starts in the preview", () => {
    fc.assert(
      fc.property(fc.array(keys, { maxLength: 60 }), (seq) => {
        const states = run(5, seq);
        return states.every((state, index) => {
          const next = states[index + 1];
          if (next === undefined || state.focus !== "preview" || state.helpOpen) return true;
          return (
            next.theme === state.theme &&
            next.colorEnabled === state.colorEnabled &&
            next.width === state.width &&
            next.selected === state.selected
          );
        });
      }),
    );
  });

  test("REQ-SHOW-04 esc from the list always exits with code 0", () => {
    fc.assert(
      fc.property(fc.array(keys, { maxLength: 40 }), (seq) => {
        const state = run(4, seq).at(-1)!;
        if (state.focus !== "list" || state.helpOpen) return true;
        const { effect } = reduceGallery(state, { name: "esc" });
        return effect.type === "exit" && effect.code === 0;
      }),
    );
  });
});
