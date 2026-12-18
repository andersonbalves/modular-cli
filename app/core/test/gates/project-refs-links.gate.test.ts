import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { projectRoot } from "./support.ts";

// REQ-GATE-19: a development link is never committed. Each case builds a throwaway repository
// that holds this project's layout under `app/core`, so the index and the commits are real.

const PROJECT = "app/core";
const LINK = "link:../api/packages/tui-components";
const WORKSPACE_WITH_LINK = `packages:\n  - packages/*\noverrides:\n  '@modular-cli/tui-components': ${LINK}\n`;
const WORKSPACE_CLEAN = "packages:\n  - packages/*\n";

let repo: string;
let project: string;

const run = (command: string, args: string[], cwd: string): string =>
  execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const git = (...args: string[]): string => run("git", args, repo);

const write = (path: string, content: string): void => {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), content);
};

const check = (args: string[] = [], env: Record<string, string> = {}) => {
  const result = spawnSync(
    process.execPath,
    [join(projectRoot, "scripts", "check-project-refs.ts"), "--root", project, ...args],
    {
      cwd: project,
      encoding: "utf8",
      env: { PATH: process.env["PATH"] ?? "", HOME: process.env["HOME"] ?? "", ...env },
    },
  );
  return { status: result.status ?? 1, output: `${result.stdout}${result.stderr}` };
};

const recordLink = (): void =>
  write(
    ".user/dev-link.json",
    JSON.stringify({
      version: 1,
      packages: ["@modular-cli/tui-components"],
      projects: { [PROJECT]: {} },
    }),
  );

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "refs-links-"));
  project = join(repo, PROJECT);
  git("init", "-q");
  git("config", "user.email", "t@example.test");
  git("config", "user.name", "t");
  write(`${PROJECT}/package.json`, JSON.stringify({ name: "scratch", private: true }));
  write(
    `${PROJECT}/packages/engine/package.json`,
    JSON.stringify({ name: "@x/engine", version: "0.1.0" }),
  );
  write(`${PROJECT}/pnpm-workspace.yaml`, WORKSPACE_CLEAN);
  git("add", "-A");
  git("commit", "-q", "-m", "base");
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

describe("REQ-GATE-19 staged and committed content", () => {
  test("a staged link override fails naming the file and the dependency, even with an active record", () => {
    write(`${PROJECT}/pnpm-workspace.yaml`, WORKSPACE_WITH_LINK);
    git("add", "-A");
    recordLink();
    const result = check(["--staged"]);
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("pnpm-workspace.yaml");
    expect(result.output).toContain("@modular-cli/tui-components");
  });

  test("--staged reads the index, not the working tree", () => {
    write(`${PROJECT}/pnpm-workspace.yaml`, WORKSPACE_WITH_LINK);
    expect(check(["--staged"]).status).toBe(0);
    git("add", "-A");
    expect(check(["--staged"]).status).not.toBe(0);
    write(`${PROJECT}/pnpm-workspace.yaml`, WORKSPACE_CLEAN);
    expect(check(["--staged"]).status).not.toBe(0);
  });

  test("a link left in a commit fails the rev check naming the file, with or without a record", () => {
    write(`${PROJECT}/pnpm-workspace.yaml`, WORKSPACE_WITH_LINK);
    git("add", "-A");
    git("commit", "-q", "-m", "oops");
    recordLink();
    const result = check(["--rev", "HEAD"]);
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("pnpm-workspace.yaml");
    expect(result.output).toContain("@modular-cli/tui-components");
    expect(check(["--rev", "HEAD~1"]).status).toBe(0);
  });

  test("a clean index and a clean commit pass", () => {
    expect(check(["--staged"]).output).toContain("ok");
    expect(check(["--rev", "HEAD"]).status).toBe(0);
  });

  test("the lockfile in the index is checked too", () => {
    write(
      `${PROJECT}/pnpm-lock.yaml`,
      "lockfileVersion: '9.0'\nimporters:\n  .:\n    dependencies:\n      '@modular-cli/tui-components':\n        specifier: x\n        version: link:../api/packages/tui-components\n",
    );
    git("add", "-A");
    const result = check(["--staged"]);
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("pnpm-lock.yaml");
  });

  test("a bad revision fails with one clear line instead of a stack trace", () => {
    const result = check(["--rev", "no-such-rev"]);
    expect(result.status).toBe(1);
    expect(result.output).toContain("cannot read the files to check");
    expect(result.output).not.toContain("at genericNodeError");
  });
});

describe("REQ-DEV-02 and REQ-GATE-19 the working tree with a development link", () => {
  test("without a record a link in the working tree fails", () => {
    write(`${PROJECT}/pnpm-workspace.yaml`, WORKSPACE_WITH_LINK);
    expect(check().status).not.toBe(0);
  });

  test("with a record the recorded link is a warning naming it, and the check passes", () => {
    write(`${PROJECT}/pnpm-workspace.yaml`, WORKSPACE_WITH_LINK);
    recordLink();
    const result = check();
    expect(result.status).toBe(0);
    expect(result.output).toContain("warning");
    expect(result.output).toContain("@modular-cli/tui-components");
  });

  test("with a record every other violation still fails", () => {
    write(
      `${PROJECT}/pnpm-workspace.yaml`,
      `${WORKSPACE_WITH_LINK}  '@modular-cli/sdk': link:../api/packages/sdk\n`,
    );
    recordLink();
    const result = check();
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("@modular-cli/sdk");
  });

  test("CI is strict: the record is ignored", () => {
    write(`${PROJECT}/pnpm-workspace.yaml`, WORKSPACE_WITH_LINK);
    recordLink();
    expect(check([], { CI: "true" }).status).not.toBe(0);
    expect(check([], { CI: "false" }).status).toBe(0);
  });

  test("a record for another project excuses nothing here", () => {
    write(`${PROJECT}/pnpm-workspace.yaml`, WORKSPACE_WITH_LINK);
    write(
      ".user/dev-link.json",
      JSON.stringify({
        version: 1,
        packages: ["@modular-cli/tui-components"],
        projects: { "app/api": {} },
      }),
    );
    expect(check().status).not.toBe(0);
  });
});
