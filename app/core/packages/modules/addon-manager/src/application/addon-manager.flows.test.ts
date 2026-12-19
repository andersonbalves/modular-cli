import type { ModuleContext } from "@modular-cli/module-api";
import { cliError, errAsync, okAsync, type HeadlessOutput } from "@modular-cli/sdk";
import { createTestContext, renderBlocks } from "@modular-cli/sdk/testing";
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

const none = { auth: false, env: [], spawn: [] };
const view = {
  packageName: "p",
  version: "1",
  trustTier: "community",
  origin: "registry",
  enabled: true,
  declared: { env: ["A", "B"] },
  effective: { auth: false, env: ["A"], spawn: [] },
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
  const base = createTestContext({ addonId: "addon-manager" });
  const context = {
    addons,
    ui: base.ui,
    scaffold: { writeProject },
    policy: { modules: [], catalog: [], communityCeiling: none },
  } as unknown as ModuleContext & typeof base;
  return { addons, context, writeProject, ui: base.captures.ui };
};
const textOf = (output: HeadlessOutput): string =>
  renderBlocks(output.blocks ?? [], { width: 500 });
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
    expect(textOf(output)).toContain("Addon p@1 instalado (community).");
    expect((await runInstallFlow(context, { spec: "" })).isErr()).toBe(true);
  });

  test("REQ-PRES-06 install and update show a spinner and close it with the outcome", async () => {
    const ok = setup();
    await runInstallFlow(ok.context, { spec: "p" });
    expect(ok.ui.map((event) => event.type)).toEqual(["spinner.start", "spinner.stop"]);

    const failing = setup();
    failing.addons.prepareInstall.mockReturnValue(
      errAsync(cliError.network("REGISTRY_DOWN", "fora")) as never,
    );
    await runInstallFlow(failing.context, { spec: "p" });
    expect(failing.ui.map((event) => event.type)).toEqual(["spinner.start", "spinner.fail"]);

    const updating = setup();
    await runUpdateFlow(updating.context, {});
    expect(updating.ui.map((event) => event.type)).toEqual(["spinner.start", "spinner.stop"]);
    updating.addons.prepareUpdate.mockReturnValue(errAsync(cliError.network("X", "x")));
    await runUpdateFlow(updating.context, {});
    expect(updating.ui.at(-1)?.type).toBe("spinner.fail");
  });

  test("REQ-INST-07 passes --grant-spawn on and warns about executables that were not granted", async () => {
    const { addons, context } = setup();
    addons.commit.mockReturnValueOnce(
      okAsync([
        { ...view, declared: { spawn: ["devin"] }, effective: { auth: false, env: [], spawn: [] } },
      ]) as never,
    );
    const output = (
      await runInstallFlow(context, { spec: "p", trust: true, grantSpawn: ["bash"] })
    )._unsafeUnwrap();
    expect(addons.commit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ grantSpawn: ["bash"] }),
    );
    expect(textOf(output)).toContain("Executáveis não concedidos: devin");
  });

  test("REQ-INST-07 grants and revokes executables through the permissions command", async () => {
    const { addons, context } = setup();
    addons.list.mockReturnValueOnce(
      okAndValue([{ ...view, granted: { env: [], spawn: ["devin", "bash"] } }]) as never,
    );
    await runPermissionsFlow(context, {
      packageName: "p",
      grantSpawn: "node",
      revokeSpawn: "bash",
    });
    expect(addons.setGrants).toHaveBeenCalledWith("p", { env: [], spawn: ["devin", "node"] });
  });

  test("an update with nothing new commits nothing", async () => {
    const { addons, context } = setup();
    const output = (await runUpdateFlow(context, {}))._unsafeUnwrap();
    expect(output.data).toEqual({ updated: [] });
    expect(addons.commit).not.toHaveBeenCalled();
    addons.prepareUpdate.mockReturnValue(okAsync({ previews: [] }));
    const updated = (await runUpdateFlow(context, { packageName: "p" }))._unsafeUnwrap();
    expect(textOf(updated)).toContain("1 addon(s) atualizado(s).");
  });

  test("delegates the remaining operations", async () => {
    const { addons, context } = setup();
    await runUninstallFlow(context, "p");
    expect(addons.uninstall).toHaveBeenCalledWith("p");
    expect((await runRollbackFlow(context))._unsafeUnwrap().data).toEqual({ generation: 3 });
    const disabled = (await runSetEnabledFlow(context, "p", false))._unsafeUnwrap();
    expect(textOf(disabled)).toContain("Addon p desabilitado.");
    expect((await runListFlow(context))._unsafeUnwrap().data).toMatchObject([{ packageName: "p" }]);
  });

  test("shows or edits the granted permissions", async () => {
    const { addons, context } = setup();
    const shown = (await runPermissionsFlow(context, { packageName: "p" }))._unsafeUnwrap();
    expect(shown.data).toMatchObject({ granted: { env: ["A"] }, ceiling: none });
    await runPermissionsFlow(context, { packageName: "p", grantEnv: "B", revokeEnv: "A" });
    expect(addons.setGrants).toHaveBeenCalledWith("p", { env: ["B"], spawn: [] });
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
