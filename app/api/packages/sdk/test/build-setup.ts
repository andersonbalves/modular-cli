import { execFileSync } from "node:child_process";
import { join } from "node:path";

/** Package-name imports resolve to `dist/`, so the tests build `ui-core` and the package once before running. */
export default function setup(): void {
  const packages = join(import.meta.dirname, "..", "..");
  for (const cwd of [join(packages, "ui-core"), join(packages, "sdk")]) {
    execFileSync("pnpm", ["exec", "tsc", "-p", "tsconfig.json"], { cwd, stdio: "inherit" });
  }
}
