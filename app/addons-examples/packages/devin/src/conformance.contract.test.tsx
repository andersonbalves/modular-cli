import { verifyAddon } from "@modular-cli/sdk/testing";
import { expect, test } from "vitest";
import manifest from "./index.js";

const sessions = () => Response.json([{ id: "sess-1", status: "running", title: "Fix" }]);

test("REQ-TKIT-08 the addon passes the public conformance helper", async () => {
  const report = await verifyAddon({
    manifest,
    fixtures: [
      {
        command: "devin sessions list",
        context: { addonSettings: { baseUrl: "https://devin.example" }, http: sessions },
        expect: { ok: true },
      },
      {
        command: "devin sessions list",
        context: { session: null },
        expect: { ok: false, category: "AUTH", code: "NO_SESSION" },
      },
      {
        command: "devin sessions list",
        context: { addonSettings: { baseUrl: "https://devin.example" }, http: sessions },
        cancel: true,
      },
    ],
  });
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
