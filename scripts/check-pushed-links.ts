/**
 * Root-level re-check for a push (REQ-GATE-19, REQ-GATE-02): runs each project's own
 * `check-project-refs` against the commit being pushed, so a development link that reached a
 * commit with the project hooks skipped (or from a project without hooks installed) still stops
 * the push. The projects stay independent: this only calls their scripts.
 *
 *   node scripts/check-pushed-links.ts [--repo <dir>] [<project> ...]
 *
 * Without projects it checks `app/api`, `app/core` and `app/addons-examples`. Tooling script.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

const DEFAULT_PROJECTS = ["app/api", "app/core", "app/addons-examples"];

const main = (): number => {
  const args = process.argv.slice(2);
  const repoFlag = args.indexOf("--repo");
  const repo = resolve(repoFlag >= 0 ? (args[repoFlag + 1] ?? ".") : ".");
  const named = args.filter((arg, index) => !arg.startsWith("--") && args[index - 1] !== "--repo");
  const projects = named.length > 0 ? named : DEFAULT_PROJECTS;

  let failed = 0;
  for (const project of projects) {
    const directory = join(repo, project);
    const script = join(directory, "scripts", "check-project-refs.ts");
    if (!existsSync(script)) continue;
    const result = spawnSync(process.execPath, [script, "--rev", "HEAD"], {
      cwd: directory,
      encoding: "utf8",
    });
    if (result.status !== 0) {
      failed += 1;
      console.error(`${project}: a development link or cross-project reference is in the pushed commit`);
      process.stderr.write(`${result.stdout}${result.stderr}`);
    }
  }
  return failed === 0 ? 0 : 1;
};

process.exitCode = main();
