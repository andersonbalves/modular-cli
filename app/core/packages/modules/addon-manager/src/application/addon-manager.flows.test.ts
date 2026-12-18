import type { ModuleContext } from "@modular-cli/module-api";
import { okAsync } from "@modular-cli/sdk";
import { describe, expect, test, vi } from "vitest";
import {
  parseCsvOption,
  runInitAddonFlow,
  runInstallFlow,
  runListFlow,
  runPermissionsFlow,
  runRollbackFlow,
  runSetEnabledFlow,
  runUninstallFlow,
  runUpdateFlow,
} from "./addon-manager.flows.js";

const none = { auth: false, env: [] };
const view = {
  packageName: "p",
  version: "1",
  trustTier: "community",
  origin: "registry",
  enabled: true,
  declared: { env: ["A", "B"] },
  effective: { auth: false, env: ["A"] },
  cache: { status: "valid" },
};
const setup = () => {
  const addons = {
    prepareInstall: vi.fn(() => okAsync({ previews: [{ ...view, existingGrant: [] }] })),
    prepareUpdate: vi.fn((): unknown => okAsync(null)),
    commit: vi.fn(() => okAsync([view])),
    uninstall: vi.fn(() => okAsync(undefined)),
    rollback: vi.fn(() => okAsync({ generation: 3 })),
    setEnabled: vi.fn(() => okAsync(undefined)),
    setGrants: vi.fn(() => okAsync(undefined)),
    list: vi.fn(() => okAndValue([view])),
  };
  const writeProject = vi.fn(() => okAsync(undefined));
  const context = {
    addons,
    scaffold: { writeProject },
    policy: { modules: [], catalog: [], communityCeiling: none },
  } as unknown as ModuleContext;
  return { addons, context, writeProject };
};
const okAndValue = <T>(value: T) => ({ isErr: () => false as const, value });

describe("REQ-INST/ADM addon manager flows", () => {
  test("parses comma separated options", () => {
    expect(parseCsvOption(" a, ,b ")).toEqual(["a", "b"]);
    expect(parseCsvOption(undefined)).toEqual([]);
  });

  test("installs with the given consent and reports the result", async () => {
    const { addons, context } = setup();
    const output = (
      await runInstallFlow(context, { spec: "p", trust: true, grantEnv: ["A"] })
    )._unsafeUnwrap();
    expect(addons.commit).toHaveBeenCalledWith(expect.anything(), {
      trust: true,
      grantEnv: ["A"],
    });
    expect(output.message).toBe("Addon p@1 instalado (community).");
    expect((await runInstallFlow(context, { spec: "" })).isErr()).toBe(true);
  });

  test("an update with nothing new commits nothing", async () => {
    const { addons, context } = setup();
    const output = (await runUpdateFlow(context, {}))._unsafeUnwrap();
    expect(output.data).toEqual({ updated: [] });
    expect(addons.commit).not.toHaveBeenCalled();
    addons.prepareUpdate.mockReturnValue(okAsync({ previews: [] }));
    const updated = (await runUpdateFlow(context, { packageName: "p" }))._unsafeUnwrap();
    expect(updated.message).toBe("1 addon(s) atualizado(s).");
  });

  test("delegates the remaining operations", async () => {
    const { addons, context } = setup();
    await runUninstallFlow(context, "p");
    expect(addons.uninstall).toHaveBeenCalledWith("p");
    expect((await runRollbackFlow(context))._unsafeUnwrap().data).toEqual({ generation: 3 });
    const disabled = (await runSetEnabledFlow(context, "p", false))._unsafeUnwrap();
    expect(disabled.message).toBe("Addon p desabilitado.");
    expect((await runListFlow(context))._unsafeUnwrap().data).toMatchObject([{ packageName: "p" }]);
  });

  test("shows or edits the granted permissions", async () => {
    const { addons, context } = setup();
    const shown = (await runPermissionsFlow(context, { packageName: "p" }))._unsafeUnwrap();
    expect(shown.data).toMatchObject({ granted: { env: ["A"] }, ceiling: none });
    await runPermissionsFlow(context, { packageName: "p", grantEnv: "B", revokeEnv: "A" });
    expect(addons.setGrants).toHaveBeenCalledWith("p", { env: ["B"] });
    const missing = await runPermissionsFlow(context, { packageName: "x" });
    expect(missing._unsafeUnwrapErr().code).toBe("ADDON_NOT_INSTALLED");
  });

  test("scaffolds a new addon project through the port", async () => {
    const { context, writeProject } = setup();
    const input = {
      directory: "d",
      id: "demo",
      packageName: "@community/demo",
      description: "Demo",
      commandPrefix: "demo",
    };
    expect((await runInitAddonFlow(context, input)).isOk()).toBe(true);
    expect(writeProject).toHaveBeenCalledWith("d", expect.any(Array));
    expect((await runInitAddonFlow(context, { ...input, id: "Bad Id" })).isErr()).toBe(true);
  });
});
