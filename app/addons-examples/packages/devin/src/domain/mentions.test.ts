import { describe, expect, test } from "vitest";
import { matchMentions, MENTION_LIMIT, toDevinMention, type LocalEntry } from "./mentions.js";

const entries: LocalEntry[] = [
  { path: "README.md", kind: "file" },
  { path: "src", kind: "dir" },
  { path: "src/main.ts", kind: "file" },
  { path: "docs/readme-old.md", kind: "file" },
];

describe("REQ-DEVIN-04 local mentions", () => {
  test("a query matches paths without case; a name that starts with it comes first; labelled by kind", () => {
    expect(matchMentions(entries, "READ")).toEqual([
      { label: "README.md", detail: "arquivo" },
      { label: "docs/readme-old.md", detail: "arquivo" },
    ]);
    expect(matchMentions(entries, "src")).toEqual([
      { label: "src", detail: "diretório" },
      { label: "src/main.ts", detail: "arquivo" },
    ]);
  });

  test("no match is an empty list; the list is bounded", () => {
    expect(matchMentions(entries, "nada")).toEqual([]);
    const many = Array.from({ length: 50 }, (_, i) => ({ path: `f${i}`, kind: "file" as const }));
    expect(matchMentions(many, "")).toHaveLength(MENTION_LIMIT);
  });

  test("a mention is sent to Devin as @ and the absolute path", () => {
    expect(toDevinMention("/work", "src/main.ts")).toBe("@/work/src/main.ts");
    expect(toDevinMention("/work/", "src")).toBe("@/work/src");
  });
});
