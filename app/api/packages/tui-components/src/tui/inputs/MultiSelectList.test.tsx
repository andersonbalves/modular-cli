import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { MultiSelectList } from "./MultiSelectList.js";

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 25));
const items = [
  { label: "um", value: 1 },
  { label: "dois", value: 2 },
  { label: "três", value: 3 },
];

describe("REQ-TUI-05 MultiSelectList twin", () => {
  test("shows checkboxes and the marked count", () => {
    const { lastFrame } = render(
      <MultiSelectList items={items} onSubmit={() => undefined} visibleCount={2} />,
    );
    expect(lastFrame()).toBe("❯ [ ] um\n  [ ] dois\n1/3 · 0 marcado(s)");
  });

  test("space toggles and enter submits the checked values", async () => {
    const onSubmit = vi.fn();
    const { stdin } = render(<MultiSelectList items={items} onSubmit={onSubmit} />);
    await tick();
    for (const key of ["j", " ", "\r"]) {
      stdin.write(key);
      await tick();
    }
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith([2]);
  });
});
