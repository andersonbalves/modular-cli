import { progressLine } from "@modular-cli/ui-core";
import { render } from "ink-testing-library";
import { afterEach, describe, expect, test, vi } from "vitest";
import { renderToString } from "../runtime/render-to-string.js";
import { ProgressBar } from "./ProgressBar.js";

afterEach(() => vi.useRealTimers());

describe("REQ-TUI-08 ProgressBar", () => {
  test("half filled with 50% at width 40, and no wider", () => {
    const text = renderToString(<ProgressBar value={5} total={10} label="baixando" width={40} />, {
      columns: 80,
      colorEnabled: false,
    });
    expect(text).toBe(progressLine({ value: 5, total: 10, label: "baixando" }, 40));
    expect(text).toContain("50%");
    expect([...text].length).toBeLessThanOrEqual(40);
    expect([...text].filter((char) => char === "█")).toHaveLength(13);
  });

  test("a value out of range is full and reads 100%", () => {
    const text = renderToString(<ProgressBar value={12} total={10} width={30} />, {
      colorEnabled: false,
    });
    expect(text).toContain("100%");
    expect(text).not.toContain("░");
  });

  test("without a width it fills the terminal width", () => {
    const text = renderToString(<ProgressBar value={1} total={2} label="x" />, {
      columns: 24,
      colorEnabled: false,
    });
    expect(text).toBe(progressLine({ value: 1, total: 2, label: "x" }, 24));
  });

  test("NO_COLOR keeps the percentage and the bar characters", () => {
    const text = renderToString(<ProgressBar value={3} total={4} width={30} />, {
      env: { NO_COLOR: "1" },
    });
    expect(text).toContain("75%");
    expect(text).not.toContain("\u001b[");
  });

  test("with color the same text is wrapped in escapes, never changed", () => {
    const colored = renderToString(<ProgressBar value={3} total={4} width={30} />, {
      colorEnabled: true,
    });
    // oxlint-disable-next-line no-control-regex -- stripping the escapes is the point
    expect(colored.replace(/\u001b\[[0-9;]*m/gu, "")).toBe(
      progressLine({ value: 3, total: 4 }, 30),
    );
  });

  test("indeterminate: no percentage, and the animation advances while mounted", async () => {
    vi.useFakeTimers();
    const screen = render(<ProgressBar label="lendo" width={24} />);
    const first = screen.lastFrame();
    expect(first).not.toContain("%");
    await vi.advanceTimersByTimeAsync(200);
    expect(screen.lastFrame()).not.toBe(first);
    screen.unmount();
  });

  test("a determinate bar sets no timer", () => {
    vi.useFakeTimers();
    const screen = render(<ProgressBar value={1} total={2} width={24} />);
    expect(vi.getTimerCount()).toBe(0);
    screen.unmount();
  });
});
