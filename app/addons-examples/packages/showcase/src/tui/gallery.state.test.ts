import { describe, expect, test } from "vitest";
import {
  WIDTH_PRESETS,
  initialGalleryState,
  reduceGallery,
  type GalleryKey,
  type GalleryState,
} from "./gallery.state.js";

const char = (value: string): GalleryKey => ({ name: "char", char: value });
const press = (state: GalleryState, key: GalleryKey) => reduceGallery(state, key);

describe("initial state", () => {
  test("REQ-SHOW-04 starts on the first component, focused on the list, dark, color on, auto width", () => {
    expect(initialGalleryState(5)).toEqual({
      count: 5,
      selected: 0,
      focus: "list",
      theme: "dark",
      colorEnabled: true,
      width: "auto",
      helpOpen: false,
    });
  });
});

describe("list focus", () => {
  test("REQ-SHOW-04 arrows and j/k move the selection and stop at the ends", () => {
    let state = initialGalleryState(3);
    state = press(state, { name: "down" }).state;
    state = press(state, char("j")).state;
    expect(state.selected).toBe(2);
    expect(press(state, { name: "down" }).state.selected).toBe(2);
    state = press(state, char("k")).state;
    state = press(state, { name: "up" }).state;
    expect(state.selected).toBe(0);
    expect(press(state, { name: "up" }).state.selected).toBe(0);
  });

  test("REQ-SHOW-04 enter focuses the preview", () => {
    expect(press(initialGalleryState(3), { name: "enter" }).state.focus).toBe("preview");
  });

  test("REQ-SHOW-04 esc on the list exits with code 0", () => {
    expect(press(initialGalleryState(3), { name: "esc" }).effect).toEqual({
      type: "exit",
      code: 0,
    });
  });

  test("REQ-SHOW-05 t toggles the theme, c the color and w cycles the width", () => {
    let state = initialGalleryState(3);
    state = press(state, char("t")).state;
    expect(state.theme).toBe("light");
    state = press(state, char("t")).state;
    expect(state.theme).toBe("dark");
    state = press(state, char("c")).state;
    expect(state.colorEnabled).toBe(false);
    const seen: unknown[] = [];
    for (let i = 0; i < WIDTH_PRESETS.length; i += 1) {
      state = press(state, char("w")).state;
      seen.push(state.width);
    }
    expect(seen).toEqual([...WIDTH_PRESETS]);
  });

  test("an unknown key changes nothing", () => {
    const state = initialGalleryState(3);
    expect(press(state, char("x"))).toEqual({ state, effect: { type: "none" } });
  });
});

describe("preview focus", () => {
  const inPreview = press(initialGalleryState(3), { name: "enter" }).state;

  test("REQ-SHOW-06 esc returns to the list without leaving the gallery", () => {
    const result = press(inPreview, { name: "esc" });
    expect(result.state.focus).toBe("list");
    expect(result.effect).toEqual({ type: "none" });
  });

  test("REQ-SHOW-06 every other key is forwarded and the controls stay put", () => {
    for (const key of [char("t"), char("c"), char("w"), char("j"), { name: "down" } as const]) {
      const result = press(inPreview, key);
      expect(result.state).toEqual(inPreview);
      expect(result.effect).toEqual({ type: "forward" });
    }
  });
});

describe("help", () => {
  test("REQ-SHOW-04 ? opens the help from either focus and any key closes it", () => {
    const opened = press(initialGalleryState(3), char("?")).state;
    expect(opened.helpOpen).toBe(true);
    expect(press(opened, { name: "down" }).state).toEqual({ ...opened, helpOpen: false });
    const inPreview = press(initialGalleryState(3), { name: "enter" }).state;
    expect(press(inPreview, char("?")).state.helpOpen).toBe(true);
  });

  test("REQ-SHOW-04 esc closes the help instead of exiting", () => {
    const opened = press(initialGalleryState(3), char("?")).state;
    const result = press(opened, { name: "esc" });
    expect(result.state.helpOpen).toBe(false);
    expect(result.effect).toEqual({ type: "none" });
  });
});
