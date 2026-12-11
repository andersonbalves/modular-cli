import { execFileSync } from "node:child_process";
import { join } from "node:path";

/** Package-name imports resolve to `dist/`, so the tests build the package once before running. */
export default function setup(): void {
  const root = join(import.meta.dirname, "..");
  execFileSync("pnpm", ["exec", "tsc", "-p", "tsconfig.json"], { cwd: root, stdio: "inherit" });
}
