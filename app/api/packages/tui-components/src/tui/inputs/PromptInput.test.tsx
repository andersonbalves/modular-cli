import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { KeymapProvider } from "../providers/KeymapProvider.js";
import { TerminalProvider } from "../providers/TerminalProvider.js";
import { ThemeProvider } from "../providers/ThemeProvider.js";
import { PromptInput } from "./PromptInput.js";
import type { CompletionTrigger } from "./prompt-completion.js";

const tick = (ms = 40): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const ENTER = "\r";
const ESC = "\u001B";
const UP = "\u001B[A";
const DOWN = "\u001B[B";
const TAB = "\t";

const mono = (node: React.ReactNode, columns = 40) => (
  <ThemeProvider colorEnabled={false}>
    <TerminalProvider columns={columns}>
      <KeymapProvider addonId="a">{node}</KeymapProvider>
    </TerminalProvider>
  </ThemeProvider>
);

const press = async (stdin: { write: (data: string) => void }, ...keys: string[]) => {
  for (const key of keys) {
    stdin.write(key);
    await tick();
  }
};

describe("REQ-TUI-11 PromptInput twin", () => {
  test("shows the placeholder while empty", () => {
    const { lastFrame } = render(mono(<PromptInput onSubmit={vi.fn()} placeholder="Pergunte" />));
    expect(lastFrame()).toContain("Pergunte");
  });

  test("ctrl+j inserts a line break and enter submits a\\nb", async () => {
    const onSubmit = vi.fn();
    const { stdin, lastFrame } = render(mono(<PromptInput onSubmit={onSubmit} />));
    await tick();
    await press(stdin, "a", "\n", "b");
    expect(lastFrame()).toContain("a\n  b");
    await press(stdin, ENTER);
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith("a\nb");
    expect(lastFrame()).not.toContain("b");
  });

  test("alt+enter inserts a line break", async () => {
    const onSubmit = vi.fn();
    const { stdin } = render(mono(<PromptInput onSubmit={onSubmit} />));
    await tick();
    await press(stdin, "a", "\u001B\r", "b", ENTER);
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith("a\nb");
  });

  test("pasted text keeps its line breaks", async () => {
    const onSubmit = vi.fn();
    const { stdin } = render(mono(<PromptInput onSubmit={onSubmit} />));
    await tick();
    await press(stdin, "um\ndois\ntres", ENTER);
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith("um\ndois\ntres");
  });

  test("onSubmit returning false keeps the text in the field", async () => {
    const onSubmit = vi.fn(() => false as const);
    const { stdin, lastFrame } = render(mono(<PromptInput onSubmit={onSubmit} />));
    await tick();
    await press(stdin, "o", "i", ENTER);
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith("oi");
    expect(lastFrame()).toContain("oi");
  });

  test("blank text is not submitted", async () => {
    const onSubmit = vi.fn();
    const { stdin } = render(mono(<PromptInput onSubmit={onSubmit} />));
    await tick();
    await press(stdin, " ", ENTER);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  test("? is typed, not sent to help", async () => {
    const onHelp = vi.fn();
    const onSubmit = vi.fn();
    const { stdin } = render(
      <KeymapProvider addonId="a" onHelp={onHelp}>
        <PromptInput onSubmit={onSubmit} />
      </KeymapProvider>,
    );
    await tick();
    await press(stdin, "?", ENTER);
    expect(onHelp).not.toHaveBeenCalled();
    expect(onSubmit).toHaveBeenCalledWith("?");
  });

  test("history with up and down", async () => {
    const { stdin, lastFrame } = render(mono(<PromptInput onSubmit={vi.fn()} />));
    await tick();
    await press(stdin, "one", ENTER, "two", ENTER, UP, UP);
    expect(lastFrame()).toContain("one");
    await press(stdin, DOWN, DOWN);
    expect(lastFrame()).not.toContain("one");
  });

  test("never draws a line wider than the terminal", async () => {
    const { stdin, lastFrame } = render(mono(<PromptInput onSubmit={vi.fn()} />, 12));
    await tick();
    await press(stdin, "x".repeat(40));
    for (const line of (lastFrame() ?? "").split("\n")) {
      expect([...line].length).toBeLessThanOrEqual(12);
    }
  });
});

const files = ["src/main.ts", "src/math.ts"];
const mention = (delay = 0): CompletionTrigger => ({
  char: "@",
  provider: (query) =>
    new Promise((resolve) =>
      setTimeout(
        () =>
          resolve(
            files
              .filter((file) => file.startsWith(query))
              .map((file) => ({ label: file, insertText: `@${file}`, detail: "arquivo" })),
          ),
        delay,
      ),
    ),
});

describe("REQ-TUI-12 PromptInput completion", () => {
  test("lists provider items and tab inserts the item", async () => {
    const onSubmit = vi.fn();
    const triggers = [mention()];
    const { stdin, lastFrame } = render(
      mono(<PromptInput onSubmit={onSubmit} triggers={triggers} />),
    );
    await tick();
    await press(stdin, "@src/ma");
    await tick();
    expect(lastFrame()).toContain("src/main.ts");
    await press(stdin, TAB);
    await press(stdin, ENTER);
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith("@src/main.ts ");
  });

  test("down selects the next item", async () => {
    const onSubmit = vi.fn();
    const triggers = [mention()];
    const { stdin } = render(mono(<PromptInput onSubmit={onSubmit} triggers={triggers} />));
    await tick();
    await press(stdin, "@src/ma");
    await tick();
    await press(stdin, DOWN, TAB, ENTER);
    expect(onSubmit).toHaveBeenCalledWith("@src/math.ts ");
  });

  test("esc closes the list only: text stays and the view's back handler does not run", async () => {
    const onBack = vi.fn();
    const triggers = [mention()];
    const { stdin, lastFrame } = render(
      <ThemeProvider colorEnabled={false}>
        <TerminalProvider columns={40}>
          <KeymapProvider addonId="a" onBack={onBack}>
            <PromptInput onSubmit={vi.fn()} triggers={triggers} />
          </KeymapProvider>
        </TerminalProvider>
      </ThemeProvider>,
    );
    await tick();
    await press(stdin, "@src/ma");
    await tick();
    await press(stdin, ESC);
    expect(lastFrame()).toContain("@src/ma");
    expect(lastFrame()).not.toContain("arquivo");
    expect(onBack).not.toHaveBeenCalled();
  });

  test("slow provider shows a loading line, and an outdated answer is discarded", async () => {
    const slow: CompletionTrigger = {
      char: "@",
      provider: (query) =>
        new Promise((resolve) =>
          setTimeout(
            () => resolve([{ label: `r:${query}`, insertText: `@${query}` }]),
            query === "a" ? 150 : 20,
          ),
        ),
    };
    const { stdin, lastFrame } = render(mono(<PromptInput onSubmit={vi.fn()} triggers={[slow]} />));
    await tick();
    await press(stdin, "@a");
    expect(lastFrame()).toContain("carregando");
    await press(stdin, "b");
    await tick(250);
    expect(lastFrame()).toContain("r:ab");
    expect(lastFrame()).not.toContain("r:a\n");
  });
});
