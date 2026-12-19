import { describe, expect, test } from "vitest";
import { demoExitKey, type DemoKey } from "./demo.state.js";

const char = (value: string): DemoKey => ({ name: "char", char: value });
const esc: DemoKey = { name: "esc" };

describe("demoExitKey", () => {
  test("REQ-SHOW-10 esc exits every demo", () => {
    for (const name of ["Stack", "SelectList", "MultiSelectList", "TextInput"]) {
      expect(demoExitKey(name, esc)).toBe(true);
    }
  });

  test("REQ-SHOW-10 q exits a demo that does not type text", () => {
    expect(demoExitKey("SelectList", char("q"))).toBe(true);
    expect(demoExitKey("Spinner", char("q"))).toBe(true);
  });

  test("REQ-SHOW-10 q is typed into TextInput instead of exiting", () => {
    expect(demoExitKey("TextInput", char("q"))).toBe(false);
  });

  test("REQ-SHOW-10 other keys belong to the demo", () => {
    expect(demoExitKey("SelectList", char("j"))).toBe(false);
    expect(demoExitKey("SelectList", { name: "other" })).toBe(false);
  });
});
