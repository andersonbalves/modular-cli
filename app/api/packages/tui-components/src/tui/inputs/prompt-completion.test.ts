import { describe, expect, test } from "vitest";
import { findActiveTrigger, type CompletionTrigger } from "./prompt-completion.js";

const provider = () => Promise.resolve([]);
const at: CompletionTrigger = { char: "@", provider };
const slash: CompletionTrigger = { char: "/", atStartOnly: true, provider };
const triggers = [at, slash];
const find = (text: string, cursor = [...text].length) => findActiveTrigger(text, cursor, triggers);

describe("REQ-TUI-12 findActiveTrigger", () => {
  test("a mention token", () => {
    expect(find("explique @src/ma")).toMatchObject({ from: 9, query: "src/ma" });
  });

  test("a bare trigger has an empty query", () => {
    expect(find("@")).toMatchObject({ from: 0, query: "" });
  });

  test("whitespace after the query closes the trigger", () => {
    expect(find("@src/main.ts ")).toBeUndefined();
  });

  test("a trigger inside a word is not a trigger", () => {
    expect(find("a@b")).toBeUndefined();
  });

  test("a start-only trigger opens only at the start", () => {
    expect(find("/mod")).toMatchObject({ from: 0, query: "mod" });
    expect(find("diga /mod")).toBeUndefined();
  });

  test("only the text before the cursor counts", () => {
    expect(find("@abc def", 3)).toMatchObject({ query: "ab" });
  });

  test("works on the last line of multi-line text", () => {
    expect(find("a\n@x")).toMatchObject({ from: 2, query: "x" });
  });
});
