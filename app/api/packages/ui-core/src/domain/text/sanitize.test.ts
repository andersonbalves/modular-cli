import { describe, expect, test } from "vitest";
import { sanitize } from "./sanitize.js";

describe("REQ-PRES-05 sanitize", () => {
  test("removes CSI, OSC and BEL, keeping the text", () => {
    expect(sanitize("\u001b[2J\u001b]0;title\u0007hello")).toBe("hello");
  });

  test("keeps newline and tab, removes the other C0 controls and DEL", () => {
    expect(sanitize("a\nb\tc\u0000d\u0008e\rf\u007fg")).toBe("a\nb\tcdefg");
  });

  test("removes C1 controls", () => {
    expect(sanitize("a\u0080b\u0085c")).toBe("abc");
  });

  test("removes colored text sequences with parameters and intermediates", () => {
    expect(sanitize("\u001b[1;31mred\u001b[0m \u001b[?25l\u001b[ q done")).toBe("red  done");
  });

  test("removes OSC terminated by ST, DCS and APC whole", () => {
    expect(sanitize("a\u001b]8;;http://x\u001b\\link\u001b]8;;\u001b\\b")).toBe("alinkb");
    expect(sanitize("a\u001bPsixel-data\u001b\\b")).toBe("ab");
    expect(sanitize("a\u001b_app-data\u0007b")).toBe("ab");
  });

  test("removes the 8-bit forms of CSI and OSC", () => {
    expect(sanitize("a\u009b31mb\u009d0;t\u009cc")).toBe("abc");
  });

  test("an unterminated string sequence drops the rest, never leaks an ESC", () => {
    expect(sanitize("keep\u001b]0;never closed")).toBe("keep");
  });

  test("removes a two-character escape and a lone ESC", () => {
    expect(sanitize("a\u001bMb\u001b")).toBe("ab");
  });

  test("a sequence rebuilt by the removal is removed too (idempotent)", () => {
    const once = sanitize("\u001b\u001b[2J[2Jx");
    expect(once).not.toContain("\u001b");
    expect(sanitize(once)).toBe(once);
  });

  test("leaves plain text, accents and emoji untouched", () => {
    expect(sanitize("ação ✔ 日本 😀")).toBe("ação ✔ 日本 😀");
    expect(sanitize("")).toBe("");
  });
});
