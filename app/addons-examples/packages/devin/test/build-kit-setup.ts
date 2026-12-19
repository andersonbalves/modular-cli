import { execFileSync } from "node:child_process";
import { join } from "node:path";

/** The workspace kit resolves to its `dist/`, so the tests build it once first. */
export default function setup(): void {
  const cwd = join(import.meta.dirname, "..", "..", "acp-kit");
  execFileSync("pnpm", ["exec", "tsc", "-p", "tsconfig.json"], { cwd, stdio: "inherit" });
}
