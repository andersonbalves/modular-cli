import { describe, expect, test } from "vitest";
import { frameHeader } from "./frame-header.js";

describe("REQ-TUI-19 frameHeader", () => {
  test("a root command shows only the addon id", () => {
    expect(frameHeader("devin", ["devin"], 80)).toBe("devin");
  });

  test("a subcommand adds the rest of the path", () => {
    expect(frameHeader("config", ["config", "set"], 80)).toBe("config › set");
    expect(frameHeader("a", ["a", "b", "c"], 80)).toBe("a › b › c");
  });

  test("an empty path shows only the addon id", () => {
    expect(frameHeader("devin", [], 80)).toBe("devin");
  });

  test("a narrow terminal cuts the text to one row", () => {
    expect(frameHeader("config", ["config", "set"], 8)).toBe("config ›");
    expect(frameHeader("devin", ["devin"], 3)).toBe("dev");
  });
});
