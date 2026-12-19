import { execFileSync } from "node:child_process";
import { join } from "node:path";

/** The workspace packages resolve to their `dist/`, so the tests build them once, in dependency order. */
export default function setup(): void {
  for (const name of ["ui-core", "sdk", "tui-components"]) {
    const cwd = join(import.meta.dirname, "..", "..", name);
    execFileSync("pnpm", ["exec", "tsc", "-p", "tsconfig.json"], { cwd, stdio: "inherit" });
  }
}
