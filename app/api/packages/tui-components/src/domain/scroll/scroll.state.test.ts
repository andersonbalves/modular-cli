import { describe, expect, test } from "vitest";
import { initialScroll, reduceScroll, type ScrollEvent } from "./scroll.state.js";

const run = (events: readonly ScrollEvent[]) => events.reduce(reduceScroll, initialScroll);
const measured = (content: number, viewport = 10): ScrollEvent => ({
  type: "measured",
  content,
  viewport,
});

describe("REQ-TUI-17/18 scroll area", () => {
  test("follows the bottom while new lines arrive", () => {
    expect(run([measured(30), measured(40)])).toMatchObject({ offset: 0, unseen: false });
  });

  test("pgup moves a page minus one line, never past the top; pgdown comes back", () => {
    expect(run([measured(30), { type: "pageUp" }]).offset).toBe(9);
    expect(
      run([measured(30), { type: "pageUp" }, { type: "pageUp" }, { type: "pageUp" }]).offset,
    ).toBe(20);
    expect(run([measured(30), { type: "pageUp" }, { type: "pageDown" }]).offset).toBe(0);
    expect(run([measured(5), { type: "pageUp" }]).offset).toBe(0);
  });

  test("while scrolled up, new lines keep the view still and mark unseen output until the bottom", () => {
    const up = run([measured(30), { type: "pageUp" }, measured(34)]);
    expect(up).toMatchObject({ offset: 13, unseen: true });
    const back = [{ type: "pageDown" } as const, { type: "pageDown" } as const].reduce(
      reduceScroll,
      up,
    );
    expect(back).toMatchObject({ offset: 0, unseen: false });
  });

  test("a taller screen keeps the first visible line and clamps at the top", () => {
    expect(
      run([measured(30), { type: "pageUp" }, { type: "pageUp" }, measured(30, 25)]).offset,
    ).toBe(3);
  });

  test("a shorter area while scrolled up keeps the first visible line", () => {
    // 30 lines, 10 rows, one page up: the first visible line is line 12 (offset 9).
    const shrunk = run([measured(30), { type: "pageUp" }, measured(30, 8)]);
    expect(30 - shrunk.offset - 8 + 1).toBe(12);
  });
});
