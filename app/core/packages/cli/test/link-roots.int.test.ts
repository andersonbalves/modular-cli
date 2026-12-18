import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
// @ts-expect-error a development-only ES module without declarations
import { linkedPackageRoots, watchRoots } from "../dev/link-roots.mjs";

// REQ-WATCH-02 and REQ-DEV-12: the roots the development entry hands to the supervisor and to the shared-instance guard.

let repo: string;
const dir = (path: string): string => {
  mkdirSync(join(repo, path), { recursive: true });
  return join(repo, path);
};

beforeEach(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), "link-roots-")));
  for (const name of ["cli", "engine", "module-api"]) dir(`app/core/packages/${name}/dist`);
  dir("app/core/packages/modules/addon-manager/dist");
  dir("app/api/packages/tui-components/dist");
  dir("app/api/packages/sdk");
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

const link = (packages: unknown): void => {
  dir(".user");
  writeFileSync(join(repo, ".user", "dev-link.json"), JSON.stringify({ packages }));
};

describe("link roots", () => {
  test("without a link only the Host build outputs are watched and nothing is guarded", () => {
    expect(linkedPackageRoots(repo)).toEqual([]);
    expect((watchRoots(repo) as string[]).map((root) => root.replace(`${repo}/`, ""))).toEqual([
      "app/core/packages/cli/dist",
      "app/core/packages/engine/dist",
      "app/core/packages/module-api/dist",
      "app/core/packages/modules/addon-manager/dist",
    ]);
  });

  test("a link guards the linked package directories and watches their dist when it exists", () => {
    link(["@modular-cli/sdk", "@modular-cli/tui-components", "@modular-cli/ui-core"]);
    expect(
      (linkedPackageRoots(repo) as string[]).map((root) => root.replace(`${repo}/`, "")),
    ).toEqual(["app/api/packages/sdk", "app/api/packages/tui-components"]);
    const watched = watchRoots(repo) as string[];
    expect(watched).toContain(join(repo, "app/api/packages/tui-components/dist"));
    expect(watched).not.toContain(join(repo, "app/api/packages/sdk/dist"));
  });

  test("a corrupt or foreign record guards nothing", () => {
    dir(".user");
    writeFileSync(join(repo, ".user", "dev-link.json"), "{ not json");
    expect(linkedPackageRoots(repo)).toEqual([]);
    link(["left-pad", 3]);
    expect(linkedPackageRoots(repo)).toEqual([]);
  });
});
