import { describe, expect, test } from "vitest";
import { hardWrap, wrapText } from "./wrap-text.js";

describe("wrapText", () => {
  test("breaks at spaces without exceeding the width", () => {
    expect(wrapText("um dois três quatro", 9)).toEqual(["um dois", "três", "quatro"]);
  });

  test("keeps explicit newlines and blank lines", () => {
    expect(wrapText("a\n\nb", 10)).toEqual(["a", "", "b"]);
  });

  test("collapses runs of spaces and turns tabs into spaces", () => {
    expect(wrapText("a   b\tc", 20)).toEqual(["a b c"]);
  });

  test("breaks a word longer than the width into pieces of at most the width", () => {
    expect(wrapText("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
    expect(wrapText("ab cdefghij", 4)).toEqual(["ab", "cdef", "ghij"]);
  });

  test("counts code points, not UTF-16 units", () => {
    expect(wrapText("😀😀😀😀😀", 2)).toEqual(["😀😀", "😀😀", "😀"]);
  });

  test("empty text is one empty line; a width below 1 is treated as 1", () => {
    expect(wrapText("", 10)).toEqual([""]);
    expect(wrapText("ab", 0)).toEqual(["a", "b"]);
    expect(wrapText("ab", Number.NaN)).toEqual(["a", "b"]);
  });
});

describe("hardWrap", () => {
  test("cuts every line at the width, keeping spaces and tabs as two spaces", () => {
    expect(hardWrap("ab  cdef\n\tx", 4)).toEqual(["ab  ", "cdef", "  x"]);
  });

  test("an empty line stays empty", () => {
    expect(hardWrap("a\n\nb", 3)).toEqual(["a", "", "b"]);
  });
});
