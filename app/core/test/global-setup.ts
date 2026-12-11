import { execFileSync } from "node:child_process";

/** Builds every package once so integration tests can run the compiled output (child processes, the CLI binary). */
export default function setup(): void {
  execFileSync("pnpm", ["run", "build"], { cwd: import.meta.dirname + "/..", stdio: "inherit" });
}
