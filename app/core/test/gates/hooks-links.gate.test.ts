import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { parse } from "yaml";
import { projectRoot } from "./support.ts";

// REQ-GATE-19 and REQ-GATE-02: a development link is blocked at the commit and at the push by
// hooks that only call `pnpm run` scripts, so a hook and a manual run give the same findings.

interface Hook {
  id: string;
  entry: string;
  stages: string[];
  pass_filenames?: boolean;
  files?: string;
}

const hooks = (): Hook[] =>
  (
    parse(readFileSync(join(projectRoot, ".pre-commit-config.yaml"), "utf8")) as {
      repos: { hooks: Hook[] }[];
    }
  ).repos.flatMap((repo) => repo.hooks);

const scripts = (): Record<string, string> =>
  (
    JSON.parse(readFileSync(join(projectRoot, "package.json"), "utf8")) as {
      scripts: Record<string, string>;
    }
  ).scripts;

describe("REQ-GATE-19 hook configuration", () => {
  test("the pre-commit stage checks the staged content of manifests, workspace file and lockfile", () => {
    const hook = hooks().find((h) => h.id === "check-project-refs-staged");
    expect(hook?.stages).toEqual(["pre-commit"]);
    expect(hook?.entry).toBe("pnpm run check-project-refs:staged");
    expect(hook?.pass_filenames).toBe(false);
    const trigger = new RegExp(hook?.files ?? "$^");
    for (const file of [
      "package.json",
      "packages/sdk/package.json",
      "pnpm-workspace.yaml",
      "pnpm-lock.yaml",
    ]) {
      expect(trigger.test(file), file).toBe(true);
    }
    expect(trigger.test("src/index.ts")).toBe(false);
  });

  test("the pre-push stage checks the pushed commit and keeps the working-tree check out of it", () => {
    const hook = hooks().find((h) => h.id === "check-project-refs");
    expect(hook?.stages).toEqual(["pre-push"]);
    expect(hook?.entry).toBe("pnpm run check-project-refs:pushed");
  });

  test("the scripts the hooks call are the manual commands, with the same flags", () => {
    expect(scripts()["check-project-refs"]).toBe("node scripts/check-project-refs.ts");
    expect(scripts()["check-project-refs:staged"]).toBe(
      "node scripts/check-project-refs.ts --staged",
    );
    expect(scripts()["check-project-refs:pushed"]).toBe(
      "node scripts/check-project-refs.ts --rev HEAD",
    );
  });

  test("the full check keeps the working-tree check, which tolerates only a recorded link", () => {
    expect(scripts()["check"]).toContain("pnpm run check-project-refs &&");
  });
});
