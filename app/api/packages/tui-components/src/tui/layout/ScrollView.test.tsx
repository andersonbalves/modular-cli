import { Box, Text } from "ink";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { ThemeProvider } from "../providers/ThemeProvider.js";
import { ScrollView } from "./ScrollView.js";

const PAGE_UP = "\u001B[5~";
const PAGE_DOWN = "\u001B[6~";
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

const View = ({ count, active = true }: { readonly count: number; readonly active?: boolean }) => (
  <ThemeProvider colorEnabled={false}>
    <Box flexDirection="column" height={6}>
      <ScrollView active={active}>
        {Array.from({ length: count }, (_, i) => (
          <Text key={i}>{`linha ${i}`}</Text>
        ))}
      </ScrollView>
      <Text>prompt</Text>
    </Box>
  </ThemeProvider>
);

describe("REQ-TUI-17/18 ScrollView", () => {
  test("shows the last lines above the prompt; pgup and pgdown scroll by a page", async () => {
    const view = render(<View count={20} />);
    await vi.waitFor(() =>
      expect(view.lastFrame()).toBe("linha 15\nlinha 16\nlinha 17\nlinha 18\nlinha 19\nprompt"),
    );
    await settle();
    view.stdin.write(PAGE_UP);
    await vi.waitFor(() => expect(view.lastFrame()?.split("\n")[0]).toBe("linha 11"));
    view.stdin.write(PAGE_DOWN);
    await vi.waitFor(() => expect(view.lastFrame()?.split("\n")[0]).toBe("linha 15"));
    view.unmount();
  });

  test("new lines while scrolled up keep the view still and say so", async () => {
    const view = render(<View count={20} />);
    await settle();
    view.stdin.write(PAGE_UP);
    await vi.waitFor(() => expect(view.lastFrame()?.split("\n")[0]).toBe("linha 11"));
    view.rerender(<View count={24} />);
    await vi.waitFor(() => expect(view.lastFrame()).toContain("conteúdo novo (pgdown)"));
    expect(view.lastFrame()?.split("\n")[0]).toBe("linha 11");
    view.unmount();
  });

  test("does not scroll while inactive", async () => {
    const view = render(<View count={20} active={false} />);
    await settle();
    view.stdin.write(PAGE_UP);
    await settle();
    expect(view.lastFrame()?.split("\n")[0]).toBe("linha 15");
    view.unmount();
  });
});
