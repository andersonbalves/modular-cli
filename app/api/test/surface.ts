import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

/**
 * Export surface of a package entry point (D11): the declarations reachable from the entry plus the
 * runtime export names. Declarations are emitted with `tsc --emitDeclarationOnly` into a temp dir.
 */
const FROM = /(?:import|export)\s[^'"]*?from\s*["'](\.[^"']*)["']/g;

const normalize = (text: string): string =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("//# sourceMappingURL"))
    .join("\n");

export const emitDeclarations = (packageRoot: string): { dir: string; dispose: () => void } => {
  const dir = mkdtempSync(join(tmpdir(), "surface-"));
  execFileSync(
    "pnpm",
    [
      "exec",
      "tsc",
      "-p",
      "tsconfig.json",
      "--declaration",
      "--emitDeclarationOnly",
      "--declarationMap",
      "false",
      "--sourceMap",
      "false",
      "--outDir",
      dir,
    ],
    { cwd: packageRoot, stdio: "pipe" },
  );
  return { dir, dispose: () => rmSync(dir, { recursive: true, force: true }) };
};

export const declarationsOf = (declarationDir: string, entry: string): string => {
  const seen = new Map<string, string>();
  const visit = (file: string): void => {
    if (seen.has(file)) return;
    const text = readFileSync(file, "utf8");
    seen.set(file, text);
    for (const match of text.matchAll(FROM)) {
      visit(resolve(dirname(file), (match[1] ?? "").replace(/\.(?:js|ts)$/, ".d.ts")));
    }
  };
  visit(join(declarationDir, entry));
  return [...seen.entries()]
    .map(([file, text]) => [relative(declarationDir, file), text] as const)
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([file, text]) => `// ${file}\n${normalize(text)}`)
    .join("\n\n");
};

export const runtimeExportNames = async (load: () => Promise<object>): Promise<string[]> =>
  Object.keys(await load()).toSorted();
