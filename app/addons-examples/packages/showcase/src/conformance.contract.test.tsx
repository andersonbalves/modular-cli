import type { TuiView, TuiViewProps } from "@modular-cli/sdk";
import { verifyAddon } from "@modular-cli/sdk/testing";
import { KeymapProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import type { FunctionComponent } from "react";
import { expect, test } from "vitest";
import manifest from "./index.js";

/** Draws the view once inside the providers the host gives it, then disposes of it. */
const renderView = (view: TuiView, props: TuiViewProps) => {
  const View = view as FunctionComponent<TuiViewProps>;
  render(
    <ThemeProvider theme="dark" colorEnabled={false}>
      <KeymapProvider addonId="showcase">
        <View {...props} />
      </KeymapProvider>
    </ThemeProvider>,
  ).unmount();
};

test("REQ-SHOW-01 the addon passes the public conformance helper", async () => {
  const report = await verifyAddon({
    manifest,
    fixtures: [
      { command: "showcase catalog", expect: { ok: true } },
      { command: "showcase blocks", expect: { ok: true } },
      {
        command: "showcase blocks",
        input: { args: {}, options: { kind: "nope" } },
        expect: { ok: false, category: "VALIDATION", code: "INVALID_BLOCK_KIND" },
      },
      {
        command: "showcase progress",
        input: { args: {}, options: { steps: 3, delay: 0 } },
        expect: { ok: true },
      },
      {
        command: "showcase spinner",
        input: { args: {}, options: { delay: 0 } },
        expect: { ok: true },
      },
      {
        command: "showcase errors",
        input: { args: {}, options: { category: "not-found" } },
        expect: { ok: false, category: "NOT_FOUND", code: "DEMO_NOT_FOUND" },
      },
      { command: "showcase gallery", renderView },
      {
        command: "showcase demo",
        input: { args: { component: "Nope" }, options: {} },
        expect: { ok: false, category: "VALIDATION", code: "UNKNOWN_COMPONENT" },
      },
      {
        command: "showcase demo",
        input: { args: { component: "SelectList" }, options: {} },
        renderView,
      },
    ],
  });
  expect(report.checks.filter(({ status }) => status === "failed" || status === "missing")).toEqual(
    [],
  );
  expect(report.passed).toBe(true);
});
