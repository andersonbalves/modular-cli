import { describe, expect, it } from "vitest";
import type { Reflection } from "./api-model";
import {
  BLOCK_PAGE_NAMES,
  CATEGORY_PAGE_NAMES,
  kebabName,
  PORT_PAGE_NAMES,
  portsOf,
} from "./sdk-vocabulary";
import { checkNamesMatch } from "../gifs/media-check";

const property = (name: string, type: Reflection["type"]): Reflection => ({
  id: 1,
  name,
  kind: 1024,
  type,
});
const ref = (name: string): Reflection["type"] => ({ type: "reference", name });
const addonContext: Reflection = {
  id: 2,
  name: "AddonContext",
  children: [
    property("addonId", { type: "intrinsic", name: "string" }),
    property("trustTier", ref("TrustTier")),
    property("config", ref("ConfigPort")),
    property("logger", ref("LoggerPort")),
    property("telemetry", ref("TelemetryPort")),
    property("auth", ref("AuthPort")),
  ],
};
const headlessContext: Reflection = {
  id: 3,
  name: "HeadlessContext",
  children: [property("ui", ref("UiPort"))],
};

describe("REQ-SDKG-01 portsOf", () => {
  it("lists the ports of AddonContext", () => {
    expect(portsOf(addonContext, headlessContext)).toEqual([
      "auth",
      "config",
      "logger",
      "telemetry",
      "ui",
    ]);
  });
  it("ignores properties that are not ports", () => {
    expect(portsOf(addonContext, undefined)).not.toContain("addonId");
    expect(portsOf({ id: 9, name: "AddonContext" }, undefined)).toEqual([]);
  });
});

describe("REQ-SDKG-06 kebabName", () => {
  it("writes block kinds and error categories as page names", () => {
    expect(kebabName("keyValue")).toBe("key-value");
    expect(kebabName("NOT_FOUND")).toBe("not-found");
    expect(kebabName("table")).toBe("table");
    expect(kebabName("INTERNAL")).toBe("internal");
  });
});

describe("REQ-SDKG-01, REQ-SDKG-06 page names", () => {
  it("names the kind without a page and the page without a kind", () => {
    const kinds = ["table", "keyValue"];
    expect(
      checkNamesMatch(kinds.map(kebabName), ["table.mdx", "index.mdx"], BLOCK_PAGE_NAMES).isErr(),
    ).toBe(true);
    const error = checkNamesMatch(
      kinds.map(kebabName),
      ["table.mdx", "key-value.mdx", "old.mdx"],
      BLOCK_PAGE_NAMES,
    )._unsafeUnwrapErr();
    expect(error).toContain("old.mdx");
    expect(checkNamesMatch(["cancelled"], ["cancelled.mdx"], CATEGORY_PAGE_NAMES).isOk()).toBe(
      true,
    );
    expect(checkNamesMatch(["ui"], [], PORT_PAGE_NAMES)._unsafeUnwrapErr()).toContain("ui.mdx");
  });
});
