import { execFileSync } from "node:child_process";
import { join } from "node:path";

/** `@modular-cli/sdk` resolves to its `dist/`, so the tests build it once before running. */
export default function setup(): void {
  const sdkRoot = join(import.meta.dirname, "..", "..", "sdk");
  execFileSync("pnpm", ["exec", "tsc", "-p", "tsconfig.json"], { cwd: sdkRoot, stdio: "inherit" });
}
