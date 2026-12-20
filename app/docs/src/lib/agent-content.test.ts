import { expect, it } from "vitest";
import { expandExamples, prefixDocLinks } from "./agent-content";

it("embeds checked examples and keeps code fences valid when source contains backticks", async () => {
  const result = await expandExamples(
    'Antes\n<ExampleCode file="sdk/demo.ts" />\nDepois',
    async () => "const value = `a ``` b`;\n",
  );
  expect(result).toContain("````ts\nconst value = `a ``` b`;\n````");
  expect(result).toContain("Antes");
  expect(result).toContain("Depois");
});

it("prefixes documentation links when exported under a base path", () => {
  expect(
    prefixDocLinks("[guia](/docs/addons/) e [externo](https://example.org/docs/)", "/cli"),
  ).toBe("[guia](/cli/docs/addons/) e [externo](https://example.org/docs/)");
});
