import { describe, expect, test } from "vitest";
import { showCliSettings } from "./show-cli-settings.js";

const settings = { theme: "dark", telemetryEnabled: true, showFarewell: false };
const sources = (text: string | undefined) => showCliSettings(settings, text).map((r) => r.source);

describe("REQ-CFG-01 effective settings", () => {
  test("attributes each value to the file or the default", () => {
    const text = "cli:\n  theme: dark\n  telemetry:\n    enabled: true\n  showFarewell: false\n";
    expect(sources(text)).toEqual(["file", "file", "file"]);
    expect(showCliSettings(settings, text).map((r) => r.value)).toEqual(["dark", true, false]);
  });

  test.each([undefined, "", "cli: 1", "a: [", "cli:\n  theme: ''\n  telemetry: 1"])(
    "%o gives defaults",
    (text) => {
      expect(sources(text)).toEqual(["default", "default", "default"]);
    },
  );
});
