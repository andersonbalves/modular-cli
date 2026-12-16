import { createTestContext } from "@modular-cli/sdk/testing";
import { ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { View as SkillsView } from "./SkillsView.js";

const tick = () => new Promise((r) => setTimeout(r, 30));

describe("@modular-cli/addon-skills SkillsView", () => {
  test("renders available skills and exits on q", async () => {
    const context = createTestContext({ addonId: "skills" });
    const onExit = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <SkillsView input={{ args: {}, options: {} }} context={context} onExit={onExit} />
      </ThemeProvider>,
    );
    await tick();
    expect(app.lastFrame()).toContain("fcis-review");
    app.stdin.write("q");
    await tick();
    expect(onExit).toHaveBeenCalledWith(0);
    app.unmount();
  });

  test("leaves ctrl+c to the host, which exits with 130", async () => {
    const onExit = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <SkillsView
          input={{ args: {}, options: {} }}
          context={createTestContext({ addonId: "skills" })}
          onExit={onExit}
        />
      </ThemeProvider>,
    );
    await tick();
    app.stdin.write("\u0003");
    await tick();
    expect(onExit).not.toHaveBeenCalled();
    app.unmount();
  });
});
