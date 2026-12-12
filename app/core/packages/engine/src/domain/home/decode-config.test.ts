import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { DEFAULT_CLI_SETTINGS, decodeConfig } from "./decode-config.js";

const FILE = "/h/config.yaml";
const codes = (text: string | undefined): string[] =>
  decodeConfig(text, FILE).warnings.map((w) => w.code);

describe("REQ-HOME-03 decodeConfig", () => {
  test("an absent or empty file means all defaults", () => {
    for (const text of [undefined, "", "   \n", "# only a comment\n", "~"]) {
      expect(decodeConfig(text, FILE)).toEqual({
        settings: DEFAULT_CLI_SETTINGS,
        addonSections: {},
        warnings: [],
      });
    }
  });

  test("reads cli settings and one section per addon", () => {
    const decoded = decodeConfig(
      [
        "cli:",
        "  theme: light",
        "  showFarewell: false",
        "  telemetry:",
        "    enabled: false",
        "skills:",
        "  limit: 3",
        "empty:",
      ].join("\n"),
      FILE,
    );
    expect(decoded.settings).toEqual({
      theme: "light",
      telemetryEnabled: false,
      showFarewell: false,
    });
    expect(decoded.addonSections).toEqual({ skills: { limit: 3 } });
    expect(decoded.warnings).toEqual([]);
  });

  test("an invalid value warns naming the key and falls back to its default", () => {
    const decoded = decodeConfig(
      "cli:\n  theme: 42\n  showFarewell: nope\n  telemetry:\n    enabled: 1\n",
      FILE,
    );
    expect(decoded.settings).toEqual(DEFAULT_CLI_SETTINGS);
    const messages = decoded.warnings.map((w) => w.message).join("\n");
    expect(messages).toContain("cli.theme");
    expect(messages).toContain("cli.showFarewell");
    expect(messages).toContain("cli.telemetry.enabled");
  });

  test("an invalid value keeps the other keys", () => {
    const decoded = decodeConfig("cli:\n  theme: 42\n  showFarewell: false\n", FILE);
    expect(decoded.settings).toEqual({ ...DEFAULT_CLI_SETTINGS, showFarewell: false });
  });

  test("unknown cli keys warn, including trustedRegistries", () => {
    const decoded = decodeConfig(
      'cli:\n  trustedRegistries: ["evil.example"]\n  telemetry:\n    endpoint: x\n',
      FILE,
    );
    expect(decoded.warnings.map((w) => w.message)).toEqual([
      "Chave desconhecida em cli: trustedRegistries (ignorada).",
      "Chave desconhecida em cli.telemetry: endpoint (ignorada).",
    ]);
  });

  test("a non-mapping cli or telemetry section warns", () => {
    expect(codes("cli: 3")).toEqual(["CONFIG_INVALID_VALUE"]);
    expect(codes("cli:\n  telemetry: 3\n")).toEqual(["CONFIG_INVALID_VALUE"]);
  });

  test("a null cli section is the defaults", () => {
    expect(decodeConfig("cli:\n", FILE).warnings).toEqual([]);
  });

  test("unparseable YAML warns naming the file and line, and uses defaults", () => {
    const decoded = decodeConfig("cli:\n  theme: [unclosed\nskills: 1\n", FILE);
    expect(decoded.settings).toEqual(DEFAULT_CLI_SETTINGS);
    expect(decoded.warnings).toHaveLength(1);
    expect(decoded.warnings[0]!.code).toBe("CONFIG_UNPARSEABLE");
    expect(decoded.warnings[0]!.message).toContain(FILE);
    expect(decoded.warnings[0]!.message).toMatch(/linha \d+/);
  });

  test("a document that is not a mapping warns", () => {
    expect(codes("- a\n- b\n")).toEqual(["CONFIG_INVALID_VALUE"]);
    expect(codes("plain text")).toEqual(["CONFIG_INVALID_VALUE"]);
  });

  test("a scalar addon section is ignored with a warning", () => {
    const decoded = decodeConfig("skills: 3\n", FILE);
    expect(decoded.addonSections).toEqual({});
    expect(decoded.warnings[0]!.message).toContain("skills");
  });

  test("never throws on arbitrary text (property)", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.string({ unit: "binary" })), (text) => {
        const decoded = decodeConfig(text, FILE);
        expect(typeof decoded.settings.theme).toBe("string");
      }),
    );
  });
});
