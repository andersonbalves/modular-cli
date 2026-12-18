import { execFileSync } from "node:child_process";
import { join } from "node:path";

/** `@modular-cli/sdk` and `@modular-cli/ui-core` resolve to their `dist/`, so the tests build them once before running. */
export default function setup(): void {
  for (const name of ["sdk", "ui-core"]) {
    const cwd = join(import.meta.dirname, "..", "..", name);
    execFileSync("pnpm", ["exec", "tsc", "-p", "tsconfig.json"], { cwd, stdio: "inherit" });
  }
}
