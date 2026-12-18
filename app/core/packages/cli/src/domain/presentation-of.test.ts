import { describe, expect, test } from "vitest";
import { presentationOf, type PresentationFacts } from "./presentation-of.js";

const facts: PresentationFacts = {
  stdoutIsTty: true,
  noColor: undefined,
  colorDepth: 8,
  columns: 100,
};
const painted = (value: PresentationFacts, theme?: string) =>
  presentationOf(value, theme).paint({ text: "x", token: "status.error" });

describe("REQ-PRES-04 presentationOf", () => {
  test("color on a capable terminal, with the width of the terminal", () => {
    expect(presentationOf(facts).width).toBe(100);
    expect(painted(facts)).toContain("[");
  });

  test.each([
    ["NO_COLOR set", { ...facts, noColor: "1" }],
    ["stdout piped", { ...facts, stdoutIsTty: false }],
    ["a monochrome terminal", { ...facts, colorDepth: 1 }],
  ])("%s means no color", (_label, value) => {
    expect(painted(value)).toBe("x");
  });

  test("an empty NO_COLOR does not turn color off", () => {
    expect(painted({ ...facts, noColor: "" })).toContain("[");
  });

  test.each([undefined, 0, -3, 1.5, Number.NaN])("width %s falls back to 80", (columns) => {
    expect(presentationOf({ ...facts, columns }).width).toBe(80);
  });

  test("the theme chooses the palette", () => {
    expect(painted(facts, "light")).not.toBe(painted(facts, "dark"));
  });
});
