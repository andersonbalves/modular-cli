import { describe, expect, test } from "vitest";
import { percentOf, progressLine } from "./progress-line.js";

const count = (text: string, char: string): number => [...text].filter((c) => c === char).length;

describe("REQ-TUI-08 progressLine determinate", () => {
  test("half of the bar is filled at 50%, within the width", () => {
    const line = progressLine({ value: 5, total: 10, label: "baixando" }, 40);
    expect(line).toBe(`baixando ${"█".repeat(13)}${"░".repeat(13)}  50%`);
    expect([...line].length).toBeLessThanOrEqual(40);
  });

  test("0% and 100% edges", () => {
    const empty = progressLine({ value: 0, total: 4 }, 20);
    const full = progressLine({ value: 4, total: 4 }, 20);
    expect(empty).toBe(`${"░".repeat(15)}   0%`);
    expect(full).toBe(`${"█".repeat(15)} 100%`);
  });

  test("a value out of range is clamped", () => {
    expect(progressLine({ value: 12, total: 10 }, 20)).toBe(
      progressLine({ value: 10, total: 10 }, 20),
    );
    expect(progressLine({ value: -3, total: 10 }, 20)).toBe(
      progressLine({ value: 0, total: 10 }, 20),
    );
    expect(progressLine({ value: Number.NaN, total: 10 }, 20)).toBe(
      progressLine({ value: 0, total: 10 }, 20),
    );
  });

  test("the percentage never reads 100% before the end", () => {
    expect(percentOf(199, 200)).toBe(99);
    expect(percentOf(200, 200)).toBe(100);
  });

  test("a long label is cut with an ellipsis to leave room for the bar", () => {
    const line = progressLine({ value: 1, total: 2, label: "x".repeat(100) }, 30);
    expect([...line].length).toBeLessThanOrEqual(30);
    expect(line).toContain("…");
    expect(line).toMatch(/ 50%$/);
  });

  test("a tiny width keeps the percentage", () => {
    expect(progressLine({ value: 1, total: 2, label: "abc" }, 4)).toBe(" 50%");
    expect(progressLine({ value: 1, total: 2 }, 3)).toBe("50%");
    expect(progressLine({ value: 1, total: 2 }, 0)).toBe("");
  });
});

describe("REQ-TUI-08 progressLine indeterminate", () => {
  test("shows no percentage and a bar that moves with the frame", () => {
    const first = progressLine({ value: 0, label: "lendo" }, 20, 0);
    const second = progressLine({ value: 0, label: "lendo" }, 20, 1);
    expect(first).not.toContain("%");
    expect(first).not.toBe(second);
    expect(count(first, "█")).toBe(3);
    expect(count(second, "█")).toBe(3);
  });

  test("a total that is not a positive integer is indeterminate", () => {
    for (const total of [0, -1, 2.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(progressLine({ value: 1, total }, 20)).not.toContain("%");
    }
  });

  test("the animation wraps around the bar", () => {
    const line = (frame: number) => progressLine({ value: 0 }, 12, frame);
    expect(line(0)).toBe(line(12));
  });
});
