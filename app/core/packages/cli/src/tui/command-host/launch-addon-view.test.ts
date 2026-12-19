import { describe, expect, test, vi } from "vitest";
import { launchAddonView } from "./launch-addon-view.js";

const tui = vi.hoisted(() => ({ mountTui: vi.fn(async () => 7) }));
vi.mock("@modular-cli/tui-components", () => tui);
vi.mock("../stdin.js", () => ({
  stdinForRun: () => "stdin",
  optionalStdin: (stdin: unknown) => ({ stdin }),
}));

describe("REQ-CMD-08 / REQ-TUI-19 addon view host", () => {
  test("mounts the request and resolves with its exit code", async () => {
    const request = {
      addonId: "a",
      commandPath: ["a", "set"],
      view: () => null,
      input: { args: {}, options: {} },
      context: {},
      theme: "dark",
      fullScreen: true,
      onError: () => {},
    };
    expect(await launchAddonView(request as never)).toBe(7);
    expect(tui.mountTui).toHaveBeenCalledWith({ ...request, stdin: "stdin" });
  });
});
