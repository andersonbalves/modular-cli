import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { SelectList } from "./SelectList.js";

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 25));
const items = [
  { label: "um", value: 1, hint: "dica" },
  { label: "dois", value: 2 },
  { label: "três", value: 3 },
];

describe("REQ-TUI-05 SelectList twin", () => {
  test("shows the window, hints and position", () => {
    const { lastFrame } = render(
      <SelectList items={items} onSelect={() => undefined} visibleCount={2} />,
    );
    expect(lastFrame()).toBe("❯ um dica\n  dois\n1/3");
  });

  test("enter selects the item under the cursor", async () => {
    const onSelect = vi.fn();
    const { stdin } = render(<SelectList items={items} onSelect={onSelect} />);
    await tick();
    stdin.write("j");
    await tick();
    stdin.write("\r");
    await tick();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(2);
  });
});
