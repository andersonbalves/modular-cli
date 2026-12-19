// REQ-DEV-16: the repository keeps a contributor guide that requires OpenSpec and is linked from the README.
// Usage: node scripts/check-contributing.ts [--repo <dir>]   (defaults to the repository root)
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const flag = process.argv.indexOf("--repo");
const repo = resolve(flag >= 0 ? (process.argv[flag + 1] ?? ".") : join(import.meta.dirname, ".."));

const problems: string[] = [];
const guidePath = join(repo, "CONTRIBUTING.md");
if (!existsSync(guidePath)) {
  problems.push("CONTRIBUTING.md is missing");
} else {
  const guide = readFileSync(guidePath, "utf8");
  if (!/openspec/i.test(guide)) problems.push("CONTRIBUTING.md does not mention OpenSpec");
  if (!/\]\((?:\.\/)?AGENTS\.md[^)]*\)/.test(guide))
    problems.push("CONTRIBUTING.md does not link AGENTS.md");
}
const readmePath = join(repo, "README.md");
const readme = existsSync(readmePath) ? readFileSync(readmePath, "utf8") : "";
if (!/\]\((?:\.\/)?CONTRIBUTING\.md[^)]*\)/.test(readme))
  problems.push("README.md does not link CONTRIBUTING.md");

for (const problem of problems) console.error(`error contributing: ${problem}`);
process.exitCode = problems.length === 0 ? 0 : 1;
