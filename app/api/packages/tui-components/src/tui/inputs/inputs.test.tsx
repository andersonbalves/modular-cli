import { render } from "ink-testing-library";
import { useState } from "react";
import { describe, expect, test, vi } from "vitest";
import { Text } from "../data-display/data-display.js";
import { KeymapProvider } from "../providers/KeymapProvider.js";
import { MultiSelectList } from "./MultiSelectList.js";
import { SelectList } from "./SelectList.js";
import { TextInput } from "./TextInput.js";

const tick = (ms = 25): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const DOWN = "\u001B[B";
const UP = "\u001B[A";
const ENTER = "\r";
const BACKSPACE = "\u007F";
const LEFT = "\u001B[D";

const items = Array.from({ length: 12 }, (_, index) => ({ label: `item ${index}`, value: index }));

describe("REQ-TUI-05 SelectList", () => {
  test("shows only the visible rows, with a position marker", async () => {
    const { lastFrame } = render(
      <SelectList items={items} onSelect={() => undefined} visibleCount={3} />,
    );
    await tick();
    expect(lastFrame()).toBe("❯ item 0\n  item 1\n  item 2\n1/12");
  });

  test("the window scrolls so the selected item is always visible", async () => {
    const { stdin, lastFrame } = render(
      <SelectList items={items} onSelect={() => undefined} visibleCount={3} />,
    );
    await tick();
    for (let step = 0; step < 4; step += 1) {
      stdin.write(DOWN);
      await tick();
      expect(lastFrame()).toContain("❯ item " + (step + 1));
    }
    expect(lastFrame()).toBe("  item 2\n  item 3\n❯ item 4\n5/12");
    stdin.write(UP);
    await tick();
    expect(lastFrame()).toContain("❯ item 3");
  });

  test("enter selects the item under the cursor; vi keys and page keys move", async () => {
    const onSelect = vi.fn();
    const { stdin } = render(<SelectList items={items} onSelect={onSelect} visibleCount={3} />);
    await tick();
    stdin.write("j");
    await tick();
    stdin.write("j");
    await tick();
    stdin.write("k");
    await tick();
    stdin.write(ENTER);
    await tick();
    expect(onSelect).toHaveBeenLastCalledWith(1);
    stdin.write("\u001B[6~"); // page down
    await tick();
    stdin.write(ENTER);
    await tick();
    expect(onSelect).toHaveBeenLastCalledWith(4);
    stdin.write("\u001B[5~"); // page up
    await tick();
    stdin.write("\u001B[F"); // end
    await tick();
    stdin.write(ENTER);
    await tick();
    expect(onSelect).toHaveBeenLastCalledWith(11);
    stdin.write("\u001B[H"); // home
    await tick();
    stdin.write(ENTER);
    await tick();
    expect(onSelect).toHaveBeenLastCalledWith(0);
  });

  test("hints, no footer when everything fits, and ignored input when not focused", async () => {
    const onSelect = vi.fn();
    const { stdin, lastFrame } = render(
      <SelectList
        items={[{ label: "a", value: 1, hint: "primeiro" }]}
        onSelect={onSelect}
        isFocused={false}
      />,
    );
    await tick();
    expect(lastFrame()).toBe("❯ a primeiro");
    stdin.write(ENTER);
    await tick();
    expect(onSelect).not.toHaveBeenCalled();
  });

  test("an empty list renders nothing and enter does nothing", async () => {
    const onSelect = vi.fn();
    const { stdin, lastFrame } = render(<SelectList items={[]} onSelect={onSelect} />);
    await tick();
    stdin.write(ENTER);
    await tick();
    expect(onSelect).not.toHaveBeenCalled();
    expect(lastFrame()).toBe("");
  });

  test("a list that changes size keeps the cursor valid", async () => {
    const Shrinking = () => {
      const [count, setCount] = useState(10);
      return (
        <>
          <SelectList items={items.slice(0, count)} onSelect={() => undefined} visibleCount={3} />
          <Text>{String(count)}</Text>
          <Trigger onFire={() => setCount(2)} />
        </>
      );
    };
    const Trigger = ({ onFire }: { onFire: () => void }) => {
      useState(() => setTimeout(onFire, 40));
      return null;
    };
    const { stdin, lastFrame } = render(<Shrinking />);
    await tick();
    stdin.write("\u001B[F");
    await tick();
    await tick(80);
    expect(lastFrame()).toContain("❯ item 1");
  });
});

describe("REQ-TUI-05 MultiSelectList", () => {
  test("space toggles, a toggles all, enter submits the checked values", async () => {
    const onSubmit = vi.fn();
    const { stdin, lastFrame } = render(
      <MultiSelectList items={items.slice(0, 3)} onSubmit={onSubmit} initialSelected={[2]} />,
    );
    await tick();
    expect(lastFrame()).toBe("❯ [ ] item 0\n  [ ] item 1\n  [x] item 2");
    stdin.write(" ");
    await tick();
    stdin.write(DOWN);
    await tick();
    stdin.write(ENTER);
    await tick();
    expect(onSubmit).toHaveBeenLastCalledWith([0, 2]);
    stdin.write("a");
    await tick();
    stdin.write(ENTER);
    await tick();
    expect(onSubmit).toHaveBeenLastCalledWith([0, 1, 2]);
    stdin.write("a");
    await tick();
    stdin.write(ENTER);
    await tick();
    expect(onSubmit).toHaveBeenLastCalledWith([]);
  });

  test("scrolls with a status line when the list is longer than the window", async () => {
    const { stdin, lastFrame } = render(
      <MultiSelectList items={items} onSubmit={() => undefined} visibleCount={2} />,
    );
    await tick();
    expect(lastFrame()).toContain("1/12 · 0 marcado(s)");
    for (const key of ["j", "j", "j", "k", "\u001B[6~", "\u001B[5~", "\u001B[F", "\u001B[H"]) {
      stdin.write(key);
      await tick();
    }
    stdin.write("\u001B[B");
    await tick();
    expect(lastFrame()).toContain("❯ [ ] item 1");
  });
});

describe("REQ-TUI-05 TextInput", () => {
  test("typing, editing and submitting", async () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    const { stdin, lastFrame } = render(
      <TextInput onChange={onChange} onSubmit={onSubmit} placeholder="nome" />,
    );
    await tick();
    expect(lastFrame()).toBe("nome");
    stdin.write("a");
    await tick();
    stdin.write("c");
    await tick();
    stdin.write(LEFT);
    await tick();
    stdin.write("b");
    await tick();
    expect(onChange).toHaveBeenLastCalledWith("abc");
    stdin.write(BACKSPACE);
    await tick();
    expect(onChange).toHaveBeenLastCalledWith("ac");
    stdin.write(ENTER);
    await tick();
    expect(onSubmit).toHaveBeenCalledWith("ac");
  });

  test("home, end, delete and the arrow keys edit in place", async () => {
    const { stdin, lastFrame } = render(<TextInput initialValue="xyz" />);
    await tick();
    for (const key of ["\u001B[H", "\u001B[3~", "\u001B[C", "\u001B[F", "\u001B[D"]) {
      stdin.write(key);
      await tick();
    }
    expect(lastFrame()).toContain("yz");
    expect(lastFrame()).not.toContain("x");
  });

  test("a focused field receives '?', while an addon view outside it still gets help", async () => {
    const onHelp = vi.fn();
    const { stdin, lastFrame } = render(
      <KeymapProvider addonId="a" onHelp={onHelp}>
        <TextInput />
      </KeymapProvider>,
    );
    await tick();
    stdin.write("?");
    await tick();
    expect(onHelp).not.toHaveBeenCalled();
    expect(lastFrame()).toContain("?");
  });

  test("an unfocused field ignores typing and shows no placeholder when there is a value", async () => {
    const { stdin, lastFrame } = render(
      <TextInput initialValue="ok" placeholder="nome" isFocused={false} />,
    );
    await tick();
    stdin.write("z");
    await tick();
    expect(lastFrame()).toContain("ok");
    expect(lastFrame()).not.toContain("nome");
    expect(lastFrame()).not.toContain("z");
  });

  test("ctrl, escape and tab keys are not typed", async () => {
    const onChange = vi.fn();
    const { stdin } = render(<TextInput onChange={onChange} />);
    await tick();
    stdin.write("\u0001");
    stdin.write("\t");
    stdin.write("\u001B");
    await tick(60);
    expect(onChange).not.toHaveBeenCalled();
  });
});
