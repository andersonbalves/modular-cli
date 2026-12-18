import { TerminalProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { EXCLUDED_EXPORTS, FOUNDATION_EXPORTS } from "../domain/completeness.js";
import { FoundationPage } from "./FoundationPage.js";

describe("FoundationPage", () => {
  test("REQ-SHOW-03 names every foundation export and every exclusion", () => {
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <TerminalProvider columns={2000}>
          <FoundationPage />
        </TerminalProvider>
      </ThemeProvider>,
    );
    const frame = (app.lastFrame() ?? "").replace(/\s+/g, " ");
    app.unmount();
    for (const name of [...FOUNDATION_EXPORTS, ...Object.keys(EXCLUDED_EXPORTS)]) {
      expect(frame, name).toContain(name);
    }
  });
});
