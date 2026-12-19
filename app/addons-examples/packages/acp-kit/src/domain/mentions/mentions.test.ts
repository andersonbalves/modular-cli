import { describe, expect, test } from "vitest";
import { encodeMentions, promptBlocks, type MentionSpan } from "./mentions.js";

const span = (label: string, path = label.slice(1)): MentionSpan<string> => ({ label, item: path });

describe("REQ-AGENT-10 encodeMentions", () => {
  test("rewrites an intact mention as text", () => {
    const out = encodeMentions("explique @src/main.ts", [span("@src/main.ts")], (s) => ({
      kind: "text",
      replacement: `@/repo/${s.item}`,
    }));
    expect(out).toEqual({ text: "explique @/repo/src/main.ts", links: [] });
  });

  test("attaches a resource link per intact mention and keeps the text", () => {
    const out = encodeMentions("veja @a.ts e @b.ts", [span("@a.ts"), span("@b.ts")], (s) => ({
      kind: "link",
      uri: `file:///${s.item}`,
      name: s.item,
    }));
    expect(out.text).toBe("veja @a.ts e @b.ts");
    expect(out.links).toEqual([
      { uri: "file:///a.ts", name: "a.ts" },
      { uri: "file:///b.ts", name: "b.ts" },
    ]);
  });

  test("an edited mention is dropped", () => {
    const encode = () => ({ kind: "link", uri: "u", name: "n" }) as const;
    expect(encodeMentions("veja @src/ma", [span("@src/main.ts")], encode).links).toEqual([]);
    expect(encodeMentions("veja @src/main.tsx", [span("@src/main.ts")], encode).links).toEqual([]);
  });

  test("the same label twice is rewritten in order", () => {
    const out = encodeMentions("@a @a", [span("@a"), span("@a")], () => ({
      kind: "text",
      replacement: "@X",
    }));
    expect(out.text).toBe("@X @X");
  });

  test("without spans the text is untouched", () => {
    expect(encodeMentions("oi @x", [], () => ({ kind: "text", replacement: "" }))).toEqual({
      text: "oi @x",
      links: [],
    });
  });

  test("prompt blocks: text first, then links", () => {
    expect(promptBlocks({ text: "t", links: [{ uri: "u", name: "n" }] })).toEqual([
      { type: "text", text: "t" },
      { type: "resource_link", uri: "u", name: "n" },
    ]);
  });
});
