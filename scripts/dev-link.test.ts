// REQ-DEV-11: development links, run through the real script over a temporary copy of the layout.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, beforeEach, describe, test } from "node:test";
import { addBlock, removeBlock } from "./dev-link.ts";

const roots: string[] = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

const WORKSPACE = 'packages:\n  - packages/*\n\nallowBuilds:\n  "@swc/core": false\n';
const LOCK = "lockfileVersion: '9.0'\nimporters:\n  .: {}\n";

// A stand-in for pnpm: a non-frozen install rewrites the lockfile, a frozen one leaves it alone.
const FAKE_PNPM = `#!/bin/sh
dir=$2
echo "$@" >> "$(dirname "$0")/pnpm.log"
case "$*" in
  *--no-frozen-lockfile*) printf '# written by the link install\\n' >> "$dir/pnpm-lock.yaml";;
esac
exit 0
`;

let root: string;
let pnpm: string;
const file = (path: string): string => readFileSync(join(root, path), "utf8");
const put = (path: string, text: string): void => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const run = (...args: string[]) => {
  const result = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "dev-link.ts"), ...args, "--root", root, "--pnpm", pnpm],
    { encoding: "utf8" },
  );
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "dev-link-"));
  roots.push(root);
  for (const project of ["app/core", "app/addons-examples"]) {
    put(`${project}/pnpm-workspace.yaml`, WORKSPACE);
    put(`${project}/pnpm-lock.yaml`, LOCK);
  }
  pnpm = join(root, "fake-pnpm.sh");
  writeFileSync(pnpm, FAKE_PNPM);
  chmodSync(pnpm, 0o755);
});

describe("REQ-DEV-11 link", () => {
  test("adds the override block to both consumers, saves the lockfiles and records the state", () => {
    const result = run("link");
    assert.equal(result.status, 0, result.output);
    assert.match(file("app/core/pnpm-workspace.yaml"), /"@modular-cli\/tui-components": link:\.\.\/api\/packages\/tui-components/u);
    assert.match(file("app/addons-examples/pnpm-workspace.yaml"), /"@modular-cli\/sdk": link:\.\.\/api\/packages\/sdk/u);
    const state = JSON.parse(file(".user/dev-link.json")) as { packages: string[]; projects: Record<string, { lockHash: string }> };
    assert.deepEqual(Object.keys(state.projects), ["app/core", "app/addons-examples"]);
    assert.ok(state.packages.includes("@modular-cli/ui-core"));
    assert.ok(state.packages.includes("@modular-cli/agent-client"));
    assert.match(file("app/core/pnpm-workspace.yaml"), /"@modular-cli\/agent-client": link:\.\.\/api\/packages\/agent-client/u);
    assert.equal(file(".user/dev-link/app-core/pnpm-lock.yaml"), LOCK);
  });

  test("status lists the links", () => {
    run("link");
    const result = run("status");
    assert.equal(result.status, 0);
    assert.match(result.output, /app\/core: linked to @modular-cli\/sdk/u);
    assert.match(result.output, /app\/addons-examples: linked/u);
  });

  test("status without a link says so", () => {
    assert.match(run("status").output, /No development link is active/u);
  });

  test("linking twice changes nothing and installs once per project", () => {
    run("link");
    const workspace = file("app/core/pnpm-workspace.yaml");
    const state = file(".user/dev-link.json");
    const second = run("link");
    assert.equal(second.status, 0);
    assert.match(second.output, /already linked/u);
    assert.equal(file("app/core/pnpm-workspace.yaml"), workspace);
    assert.equal(file(".user/dev-link.json"), state);
    assert.equal(file("pnpm.log").trim().split("\n").length, 2);
  });

  test("a workspace file that already has overrides is refused before anything is written", () => {
    put("app/core/pnpm-workspace.yaml", `${WORKSPACE}overrides:\n  foo: 1.0.0\n`);
    const result = run("link");
    assert.equal(result.status, 1);
    assert.match(result.output, /app\/core\/pnpm-workspace\.yaml already has an "overrides:" section/u);
    assert.equal(existsSync(join(root, ".user", "dev-link.json")), false);
  });
});

describe("REQ-DEV-11 unlink", () => {
  test("restores manifests and lockfiles byte for byte and forgets the state", () => {
    run("link");
    const result = run("unlink");
    assert.equal(result.status, 0, result.output);
    for (const project of ["app/core", "app/addons-examples"]) {
      assert.equal(file(`${project}/pnpm-workspace.yaml`), WORKSPACE);
      assert.equal(file(`${project}/pnpm-lock.yaml`), LOCK);
    }
    assert.equal(existsSync(join(root, ".user", "dev-link.json")), false);
    assert.equal(existsSync(join(root, ".user", "dev-link")), false);
    assert.match(file("pnpm.log"), /--frozen-lockfile/u);
  });

  test("refuses after another change to a lockfile, names it and touches nothing", () => {
    run("link");
    put("app/core/pnpm-lock.yaml", `${file("app/core/pnpm-lock.yaml")}# someone else\n`);
    const before = file("app/core/pnpm-workspace.yaml");
    const result = run("unlink");
    assert.equal(result.status, 1);
    assert.match(result.output, /CONFLICT\/DEV_LINK_STATE_CHANGED: app\/core\/pnpm-lock\.yaml/u);
    assert.equal(file("app/core/pnpm-workspace.yaml"), before);
    assert.match(file("app/core/pnpm-lock.yaml"), /someone else/u);
    assert.ok(existsSync(join(root, ".user", "dev-link.json")));
  });

  test("keeps edits made to the workspace file outside the block", () => {
    run("link");
    put("app/core/pnpm-workspace.yaml", `${file("app/core/pnpm-workspace.yaml")}\nminimumReleaseAge: 5\n`);
    run("unlink");
    assert.equal(file("app/core/pnpm-workspace.yaml"), `${WORKSPACE}\nminimumReleaseAge: 5\n`);
  });

  test("without a link it does nothing", () => {
    const result = run("unlink");
    assert.equal(result.status, 0);
    assert.match(result.output, /No development link is active/u);
  });
});

describe("block helpers", () => {
  test("removeBlock undoes addBlock exactly", () => {
    assert.equal(removeBlock(addBlock(WORKSPACE, "app/core")), WORKSPACE);
  });

  test("addBlock is idempotent", () => {
    const once = addBlock(WORKSPACE, "app/core");
    assert.equal(addBlock(once, "app/core"), once);
  });
});

describe("REQ-DEV-11 state stays out of Git", () => {
  test(".user/dev-link.json is ignored by the repository", () => {
    const result = spawnSync("git", ["check-ignore", "-q", ".user/dev-link.json"], {
      cwd: join(import.meta.dirname, ".."),
    });
    assert.equal(result.status, 0);
  });
});
