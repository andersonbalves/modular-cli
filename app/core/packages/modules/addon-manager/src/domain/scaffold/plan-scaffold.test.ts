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

  describe("REQ-SCAF-04 generated code follows the visual identity", () => {
    const plan = () =>
      planAddonScaffold({
        id: "my-tool",
        packageName: "@acme/addon-my-tool",
        description: "My tool addon",
        commandPrefix: "mytool",
        hostSdkVersion: "0.1.3",
      })._unsafeUnwrap();
    const fileOf = (path: string) => plan().find((f) => f.path === path)?.content ?? "";

    test("the generated handler returns blocks, uses ui and never writes to the terminal", () => {
      const handler = fileOf("src/adapters/inbound/hello.headless.ts");
      expect(handler).toContain("blocks:");
      expect(handler).toContain("context.ui.spinner");
      expect(handler).not.toMatch(/console\.|process\.std(?:out|err)/u);
      expect(handler).not.toContain("message: greeting.message,\n  });");
    });

    test("the generated test checks blocks, ui and conformance", () => {
      const test = fileOf("src/index.test.ts");
      expect(test).toContain("renderBlocks");
      expect(test).toContain("verifyAddon");
      expect(test).toContain('status("terminal-writes")');
    });

    test("the generated lint forbids console and direct terminal writes", () => {
      const pkg = JSON.parse(fileOf("package.json")) as { scripts: Record<string, string> };
      expect(pkg.scripts["lint"]).toContain("check-terminal-writes.mjs");
      expect(JSON.parse(fileOf(".oxlintrc.json")).rules["no-console"]).toBe("error");
      expect(fileOf("scripts/check-terminal-writes.mjs")).toContain("process");
    });
  });

  describe("REQ-SCAF-05 watch loop for the generated project", () => {
    const plan = () =>
      planAddonScaffold({
        id: "my-tool",
        packageName: "@acme/addon-my-tool",
        description: "My tool addon",
        commandPrefix: "mytool",
        hostSdkVersion: "0.1.3",
      })._unsafeUnwrap();
    const fileOf = (path: string) => plan().find((f) => f.path === path)?.content ?? "";

    test("package.json has a dev script that runs the compiler in watch mode", () => {
      const pkg = JSON.parse(fileOf("package.json")) as { scripts: Record<string, string> };
      expect(pkg.scripts["dev"]).toBe("tsc -p tsconfig.json --watch --preserveWatchOutput");
      expect(pkg.scripts["build"]).toBe("tsc -p tsconfig.json");
    });

    test("the README describes the two-terminal loop with the project's prefix", () => {
      const readme = fileOf("README.md");
      expect(readme).toContain("pnpm run dev");
      expect(readme).toContain("MODULAR_CLI_DEV_ADDONS=$(pwd) modular-cli --watch mytool hello");
      expect(readme).toMatch(/dois terminais/iu);
      expect(readme).toContain("MODULAR_CLI_WATCH_INTERVAL");
    });

    test("the loop is not offered for CI", () => {
      expect(fileOf("README.md")).toMatch(/CI/u);
    });
  });
});
