import { ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { expect, test, vi } from "vitest";
import { PathConsent } from "./PathConsent.js";

const tick = () => new Promise((resolve) => setTimeout(resolve, 25));
test("REQ-INSTL-04 accepts or declines PATH consent", async () => {
  for (const [input, expected] of [
    ["y", true],
    ["n", false],
  ] as const) {
    const onDone = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <PathConsent bin="/home/me/bin" onDone={onDone} />
      </ThemeProvider>,
    );
    await tick();
    expect(app.lastFrame()).toContain("/home/me/bin");
    app.stdin.write(input);
    await tick();
    expect(onDone).toHaveBeenCalledWith(expected);
    app.unmount();
  }
});
