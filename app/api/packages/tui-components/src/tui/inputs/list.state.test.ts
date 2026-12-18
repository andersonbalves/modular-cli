import { describe, expect, test } from "vitest";
import { initialListState, listReducer, type ListAction } from "./list.state.js";

const run = (...actions: ListAction["type"][]) =>
  actions.reduce(
    (state, type) => listReducer(state, { type } as ListAction),
    initialListState(10, 3),
  );

describe("REQ-TUI-05 list state", () => {
  test("moves, clamps and scrolls the window with the cursor", () => {
    expect(run("up")).toMatchObject({ cursor: 0, start: 0 });
    expect(run("down", "down", "down")).toMatchObject({ cursor: 3, start: 1 });
    expect(run("end")).toMatchObject({ cursor: 9, start: 7 });
    expect(run("end", "down", "home")).toMatchObject({ cursor: 0, start: 0 });
    expect(run("pageDown", "pageDown", "pageUp")).toMatchObject({ cursor: 3 });
  });

  test("resize keeps the cursor inside the new list and shows at least one row", () => {
    const state = listReducer(run("end"), { type: "resize", count: 2, visible: 0 });
    expect(state).toEqual({ count: 2, visible: 1, cursor: 1, start: 1 });
    expect(initialListState(0, 3)).toEqual({ count: 0, visible: 3, cursor: 0, start: 0 });
  });
});
