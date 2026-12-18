import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { ThemeProvider } from "../providers/ThemeProvider.js";
import { TextInput } from "./TextInput.js";

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 25));
const monochrome = (node: React.ReactNode) => (
  <ThemeProvider colorEnabled={false}>{node}</ThemeProvider>
);

describe("REQ-TUI-03/05 TextInput twin", () => {
  test("shows the placeholder while empty", () => {
    expect(render(<TextInput placeholder="nome" />).lastFrame()).toBe("nome");
  });

  test("marks the cursor without color", () => {
    expect(render(monochrome(<TextInput initialValue="ab" />)).lastFrame()).toBe("ab▏");
  });

  test("reports edits and submits the value", async () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    const { stdin } = render(<TextInput onChange={onChange} onSubmit={onSubmit} />);
    await tick();
    for (const key of ["a", "b", "\u007F", "\r"]) {
      stdin.write(key);
      await tick();
    }
    expect(onChange.mock.calls).toEqual([["a"], ["ab"], ["a"]]);
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith("a");
  });
});
