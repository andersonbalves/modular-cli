import type { SettingValue } from "@modular-cli/module-api";
import { parseDocument } from "yaml";
import type { CliSettings } from "../../domain/home/decode-config.js";

export type CliSettingKey = "cli.theme" | "cli.telemetry.enabled" | "cli.showFarewell";

export interface CliSettingRow {
  readonly key: CliSettingKey;
  readonly value: SettingValue;
  readonly source: "file" | "default";
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Computes effective CLI settings with their source (`file` vs `default`) (REQ-CFG-01). */
export const showCliSettings = (
  settings: CliSettings,
  rawConfigText: string | undefined,
): readonly CliSettingRow[] => {
  let cliSection: Record<string, unknown> | undefined;
  if (rawConfigText !== undefined && rawConfigText.trim() !== "") {
    try {
      const doc = parseDocument(rawConfigText);
      if (doc.errors.length === 0) {
        const js = doc.toJS() as unknown;
        if (isRecord(js) && isRecord(js["cli"])) {
          cliSection = js["cli"];
        }
      }
    } catch {
      // Fall back to default attribution
    }
  }

  const telemetry =
    cliSection !== undefined && isRecord(cliSection["telemetry"])
      ? cliSection["telemetry"]
      : undefined;

  return [
    {
      key: "cli.theme",
      value: settings.theme,
      source:
        cliSection !== undefined &&
        typeof cliSection["theme"] === "string" &&
        cliSection["theme"].trim() !== ""
          ? "file"
          : "default",
    },
    {
      key: "cli.telemetry.enabled",
      value: settings.telemetryEnabled,
      source:
        telemetry !== undefined && typeof telemetry["enabled"] === "boolean" ? "file" : "default",
    },
    {
      key: "cli.showFarewell",
      value: settings.showFarewell,
      source:
        cliSection !== undefined && typeof cliSection["showFarewell"] === "boolean"
          ? "file"
          : "default",
    },
  ];
};
