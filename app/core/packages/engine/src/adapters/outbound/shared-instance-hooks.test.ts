import { pathToFileURL } from "node:url";
import { describe, expect, test, vi } from "vitest";
import { installSharedInstanceHooks } from "./shared-instance-hooks.js";

type Resolve = (
  specifier: string,
  context: { parentURL: string },
  next: (specifier: string, context: { parentURL: string }) => unknown,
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
    const next = (_specifier: string, context: { parentURL: string }) => context.parentURL;
    const addon = pathToFileURL("/addons/a/i.js").href;
    expect(resolve("react", { parentURL: addon }, next)).toBe("file:///host/x.js");
    expect(resolve("./local.js", { parentURL: addon }, next)).toBe(addon);
    expect(resolve("react", { parentURL: "file:///other.js" }, next)).toBe("file:///other.js");
    hooks.deregister();
    expect(node.deregister).toHaveBeenCalled();
  });
});
