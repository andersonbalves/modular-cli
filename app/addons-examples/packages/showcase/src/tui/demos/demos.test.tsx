import { TerminalProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { COMPONENT_ENTRIES } from "../../domain/catalog.js";
import { DEMOS, INTERACTIVE_DEMOS } from "./demos.js";

describe("DEMOS", () => {
  test("REQ-SHOW-06 has exactly one demo for every component entry", () => {
    expect(Object.keys(DEMOS).toSorted()).toEqual(COMPONENT_ENTRIES.map(({ id }) => id).toSorted());
  });

  test("REQ-SHOW-06 only input components are interactive", () => {
    expect([...INTERACTIVE_DEMOS].toSorted()).toEqual([
      "Collapsible",
      "MultiSelectList",
      "PromptInput",
      "ScrollView",
      "SelectList",
      "TextInput",
    ]);
    for (const id of INTERACTIVE_DEMOS) expect(DEMOS[id]).toBeDefined();
  });

  test.each(Object.keys(DEMOS))(
    "REQ-SHOW-08 the %s demo renders something under both themes",
    (id) => {
      const Demo = DEMOS[id]!;
      for (const theme of ["dark", "light"]) {
        const app = render(
          <ThemeProvider theme={theme} colorEnabled={false}>
            <TerminalProvider columns={60}>
              <Demo focused={false} />
            </TerminalProvider>
          </ThemeProvider>,
        );
        expect((app.lastFrame() ?? "").trim()).not.toBe("");
        app.unmount();
      }
    },
  );
});
