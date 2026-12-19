import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, test, vi } from "vitest";
import { installSharedInstanceHooks } from "./shared-instance-hooks.js";

type Resolve = (
  specifier: string,
  context: { parentURL: string },
  next: (specifier: string, context: { parentURL: string }) => { url: string },
) => unknown;
const node = vi.hoisted(() => ({ deregister: vi.fn(), registerHooks: vi.fn() }));
vi.mock("node:module", () => ({ registerHooks: node.registerHooks }));

describe("shared instance hooks (design D6)", () => {
  test("redirects shared imports of guarded code to the host", () => {
    node.registerHooks.mockReturnValue({ deregister: node.deregister });
    const hooks = installSharedInstanceHooks({
      hostParentUrl: "file:///host/x.js",
      guardedRoots: ["/addons"],
    });
    const [options] = node.registerHooks.mock.calls[0] ?? [];
    const { resolve } = options as { resolve: Resolve };
    // Stands in for Node's resolution: answers with the parent it was asked from.
    const next = (_specifier: string, context: { parentURL: string }) => ({
      url: context.parentURL,
    });
    const addon = pathToFileURL("/addons/a/i.js").href;
    expect(resolve("react", { parentURL: addon }, next)).toEqual({ url: "file:///host/x.js" });
    expect(resolve("./local.js", { parentURL: addon }, next)).toEqual({ url: addon });
    expect(resolve("react", { parentURL: "file:///other.js" }, next)).toEqual({
      url: "file:///other.js",
    });
    // A dependency of the addon resolved outside its directory (a pnpm workspace) is guarded too.
    const dep = "file:///w/node_modules/.pnpm/c@1/node_modules/@m/acp-kit/dist/i.js";
    expect(resolve("@m/acp-kit", { parentURL: addon }, () => ({ url: dep }))).toEqual({
      url: dep,
    });
    expect(resolve("react", { parentURL: dep }, next)).toEqual({ url: "file:///host/x.js" });
    hooks.deregister();
    expect(node.deregister).toHaveBeenCalled();
  });

  test("guards a workspace dependency linked outside node_modules by its package directory", () => {
    const workspace = mkdtempSync(join(tmpdir(), "hooks-"));
    try {
      const kit = join(workspace, "packages", "kit");
      mkdirSync(join(kit, "dist"), { recursive: true });
      writeFileSync(join(kit, "package.json"), "{}");
      node.registerHooks.mockReturnValue({ deregister: node.deregister });
      installSharedInstanceHooks({
        hostParentUrl: "file:///host/x.js",
        guardedRoots: [join(workspace, "packages", "addon")],
      });
      const [options] = node.registerHooks.mock.calls.at(-1) ?? [];
      const { resolve } = options as { resolve: Resolve };
      const next = (_specifier: string, context: { parentURL: string }) => ({
        url: context.parentURL,
      });
      const addon = pathToFileURL(join(workspace, "packages", "addon", "i.js")).href;
      const dep = pathToFileURL(join(kit, "dist", "i.js")).href;
      resolve("@m/kit", { parentURL: addon }, () => ({ url: dep }));
      expect(
        resolve(
          "react",
          { parentURL: pathToFileURL(join(kit, "dist", "deep", "v.js")).href },
          next,
        ),
      ).toEqual({
        url: "file:///host/x.js",
      });
    } finally {
      rmSync(workspace, { recursive: true, force: true });
    }
  });
});
