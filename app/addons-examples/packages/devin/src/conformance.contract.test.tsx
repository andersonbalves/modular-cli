import type { TuiView, TuiViewProps } from "@modular-cli/sdk";
import { verifyAddon } from "@modular-cli/sdk/testing";
import { KeymapProvider, TerminalProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import type { FunctionComponent } from "react";
import { expect, test } from "vitest";
import manifest from "./index.js";

/** Draws the view once inside the providers the host gives it, then disposes of it. */
const renderView = (view: TuiView, props: TuiViewProps) => {
  const View = view as FunctionComponent<TuiViewProps>;
  render(
    <ThemeProvider theme="dark" colorEnabled={false}>
      <TerminalProvider columns={80}>
        <KeymapProvider addonId="devin">
          <View {...props} />
        </KeymapProvider>
      </TerminalProvider>
    </ThemeProvider>,
  ).unmount();
};

test("REQ-DEVIN-01 the addon passes the public conformance helper", async () => {
  const report = await verifyAddon({ manifest, fixtures: [{ command: "devin", renderView }] });
  expect(report.checks.filter(({ status }) => status === "failed" || status === "missing")).toEqual(
    [],
  );
});

test("REQ-TKIT-08 a host without the addon's apiVersion is diagnosed", async () => {
  const report = await verifyAddon({ manifest, fixtures: [], supportedApiVersions: [2] });
  expect(report.passed).toBe(false);
  expect(report.checks.find(({ id }) => id === "api-version")).toMatchObject({
    status: "failed",
    findings: [{ code: "UNSUPPORTED_API_VERSION" }],
  });
});
