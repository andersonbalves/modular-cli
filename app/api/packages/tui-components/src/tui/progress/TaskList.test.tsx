import { SPINNER_FRAMES, taskLine } from "@modular-cli/ui-core";
import { render } from "ink-testing-library";
import { afterEach, describe, expect, test, vi } from "vitest";
import { renderToString } from "../runtime/render-to-string.js";
import { TaskList, type TaskItem } from "./TaskList.js";

afterEach(() => vi.useRealTimers());

const all: readonly TaskItem[] = [
  { text: "um", status: "pending" },
  { text: "dois", status: "running" },
  { text: "três", status: "done" },
  { text: "quatro", status: "failed" },
  { text: "cinco", status: "skipped" },
];

describe("REQ-TUI-09 TaskList", () => {
  test("every status has a different symbol under NO_COLOR", () => {
    const text = renderToString(<TaskList items={all} />, { env: { NO_COLOR: "1" } });
    expect(text).toBe(
      ["○ um", `${SPINNER_FRAMES[0]} dois`, "✔ três", "✖ quatro", "⊘ cinco"].join("\n"),
    );
    expect(text).not.toContain("\u001b[");
  });

  test("a long item is cut with an ellipsis and no line exceeds the width", () => {
    const text = renderToString(
      <TaskList
        items={[{ text: "um item com um texto longo demais", status: "done" }]}
        width={14}
      />,
      { colorEnabled: false },
    );
    expect(text).toBe(taskLine("done", "um item com um texto longo demais", 14));
    expect(text.endsWith("…")).toBe(true);
    expect([...text].length).toBeLessThanOrEqual(14);
  });

  test("without a width it uses the terminal width", () => {
    const text = renderToString(
      <TaskList items={[{ text: "x".repeat(50), status: "pending" }]} />,
      { columns: 20, colorEnabled: false },
    );
    expect([...text].length).toBeLessThanOrEqual(20);
  });

  test("the running item animates like Spinner while mounted", async () => {
    vi.useFakeTimers();
    const screen = render(<TaskList items={[{ text: "publicar", status: "running" }]} />);
    const first = screen.lastFrame();
    await vi.advanceTimersByTimeAsync(80);
    expect(screen.lastFrame()).not.toBe(first);
    screen.unmount();
  });

  test("without a running item no timer is set", () => {
    vi.useFakeTimers();
    const screen = render(<TaskList items={all.filter((item) => item.status !== "running")} />);
    expect(vi.getTimerCount()).toBe(0);
    screen.unmount();
  });

  test("an empty list renders nothing", () => {
    expect(renderToString(<TaskList items={[]} />, { colorEnabled: false })).toBe("");
  });
});
