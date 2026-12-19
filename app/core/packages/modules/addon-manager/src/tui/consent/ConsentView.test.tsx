import type { ConsentPreview } from "@modular-cli/module-api";
import { ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { ConsentView } from "./ConsentView.js";

const tick = () => new Promise((r) => setTimeout(r, 30));

const preview: ConsentPreview = {
  packageName: "@community/demo",
  version: "1.2.0",
  trustTier: "community",
  origin: "registry",
  resolvedHost: "registry.npmjs.org",
  declared: { auth: false, env: ["API_KEY", "DEBUG_MODE"], spawn: [] },
  effective: { auth: false, env: [], spawn: [] },
  ceiling: { auth: false, env: ["*"], spawn: [] },
  existingGrant: [],
  requiresConsent: true,
};

describe("REQ-INST-07 ConsentView", () => {
  test("displays trust tier, origin, declared vs effective permissions and allows toggling env vars and confirming", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <ConsentView preview={preview} onConfirm={onConfirm} onCancel={onCancel} />
      </ThemeProvider>,
    );
    await tick();

    const frame = app.lastFrame() ?? "";
    expect(frame).toContain("@community/demo@1.2.0");
    expect(frame).toContain("community");
    expect(frame).toContain("registry.npmjs.org");
    expect(frame).toContain("API_KEY");
    expect(frame).toContain("DEBUG_MODE");

    // Toggle first env var with space, then confirm with Enter
    app.stdin.write(" ");
    await tick();
    expect(app.lastFrame()).toContain("[x] API_KEY");

    app.stdin.write("\r");
    await tick();
    expect(onConfirm).toHaveBeenCalledWith(["API_KEY"]);
    expect(onCancel).not.toHaveBeenCalled();
    app.unmount();
  });

  test("cancels on Escape without confirming", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <ConsentView preview={preview} onConfirm={onConfirm} onCancel={onCancel} />
      </ThemeProvider>,
    );
    await tick();
    app.stdin.write("\u001B");
    await tick();
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
    app.unmount();
  });
});
