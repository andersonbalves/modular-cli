import { describe, expect, test } from "vitest";
import { planAddonScaffold } from "./plan-scaffold.js";

describe("REQ-SCAF-01..02 planAddonScaffold", () => {
  test("plans project files with peerDependencies derived from host SDK version", () => {
    const files = planAddonScaffold({
      id: "my-tool",
      packageName: "@acme/addon-my-tool",
      description: "My tool addon",
      commandPrefix: "mytool",
      hostSdkVersion: "0.1.3",
    })._unsafeUnwrap();

    const pkg = JSON.parse(files.find((f) => f.path === "package.json")!.content) as {
      name: string;
      peerDependencies: Record<string, string>;
      scripts: Record<string, string>;
    };
    expect(pkg.name).toBe("@acme/addon-my-tool");
    expect(pkg.peerDependencies["@modular-cli/sdk"]).toBe("^0.1.0");
    expect(pkg.peerDependencies["@modular-cli/tui-components"]).toBe("^0.1.0");
    expect(pkg.scripts["typecheck"]).toBeDefined();
    expect(pkg.scripts["lint"]).toBeDefined();
    expect(pkg.scripts["test"]).toBeDefined();
    expect(files.some((f) => f.path === "README.md")).toBe(true);
    expect(files.some((f) => f.path === "AGENTS.md")).toBe(true);
    expect(files.some((f) => f.path === "src/index.ts")).toBe(true);
    expect(files.some((f) => f.path === "src/index.test.ts")).toBe(true);
  });

  test("rejects reserved command prefix with RESERVED_COMMAND_ROOT", () => {
    const err = planAddonScaffold({
      id: "my-tool",
      packageName: "@acme/my-tool",
      description: "desc",
      commandPrefix: "config",
      hostSdkVersion: "0.1.0",
    })._unsafeUnwrapErr();
    expect(err.code).toBe("RESERVED_COMMAND_ROOT");
  });

  test("rejects invalid addon id with INVALID_ADDON_ID", () => {
    const err = planAddonScaffold({
      id: "INVALID ID",
      packageName: "@acme/my-tool",
      description: "desc",
      commandPrefix: "mytool",
      hostSdkVersion: "0.1.0",
    })._unsafeUnwrapErr();
    expect(err.code).toBe("INVALID_ADDON_ID");
  });
});
