import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, test } from "vitest";

const packageRoot = join(import.meta.dirname, "..");
const distRoot = join(packageRoot, "dist");

const IMPORT =
  /(?:import|export)\s[^'"]*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

type Graph = { files: string[]; external: string[] };

/** Follows relative imports from an entry file of `dist/` and collects the bare specifiers it reaches. */
const walk = (entry: string): Graph => {
  const files = new Set<string>();
  const external = new Set<string>();
  const visit = (file: string): void => {
    if (files.has(file)) return;
    files.add(file);
    for (const match of readFileSync(file, "utf8").matchAll(IMPORT)) {
      const specifier = match[1] ?? match[2] ?? match[3] ?? "";
      if (specifier.startsWith(".")) visit(resolve(dirname(file), specifier));
      else external.add(specifier);
    }
  };
  visit(entry);
  return { files: [...files].map((f) => relative(distRoot, f)), external: [...external] };
};

describe("REQ-TKIT-01 main entry import graph (lazy-loading impact)", () => {
  const graph = walk(join(distRoot, "index.js"));

  test("reaches only sdk files, never the testing kit", () => {
    expect(graph.files.every((file) => !file.startsWith("testing"))).toBe(true);
    expect(graph.files.every((file) => file.endsWith(".js"))).toBe(true);
  });

  test("reaches only its three runtime dependencies", () => {
    const allowed = new Set(["neverthrow", "ts-pattern", "@standard-schema/spec"]);
    expect(graph.external.filter((name) => !allowed.has(name))).toEqual([]);
  });

  test("never reaches ui-core: only the testing entry renders blocks", () => {
    expect(graph.external.some((name) => name.startsWith("@modular-cli/"))).toBe(false);
    const testing = walk(join(distRoot, "testing.js"));
    expect(testing.external).toContain("@modular-cli/ui-core");
  });

  test("never reaches react, ink or a JSON file", () => {
    const everything = [...graph.files, ...graph.external];
    expect(everything.some((name) => /^(react|ink)(\/|$)/.test(name))).toBe(false);
    expect(everything.some((name) => name.endsWith(".json"))).toBe(false);
  });
});
