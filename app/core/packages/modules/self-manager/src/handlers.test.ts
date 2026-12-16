import { okAsync } from "@modular-cli/sdk";
import { createTestContext, runCommand } from "@modular-cli/sdk/testing";
import { expect, test, vi } from "vitest";
import manifest from "./index.js";

test("self commands forward options and report installation results", async () => {
  const installation = {
    update: vi.fn(() => okAsync({ version: "0.2.0", upToDate: false })),
    rollback: vi.fn(() => okAsync({ version: "0.1.0" })),
    status: vi.fn(() =>
      okAsync({
        activeVersion: "0.2.0",
        nodeVersion: "26.15.0",
        installedVersions: ["0.1.0", "0.2.0"],
        channel: "latest" as const,
        binOnPath: true,
      }),
    ),
    uninstall: vi.fn(() => okAsync(undefined)),
  };
  const context = { ...createTestContext({ addonId: "self-manager" }), installation };
  const command = (name: string) =>
    manifest.commands.find((item) => item.path.join(" ") === `self ${name}`)!;
  expect(
    (
      await runCommand(command("update"), context, { args: {}, options: { channel: "dev" } })
    )._unsafeUnwrap().message,
  ).toContain("0.2.0");
  expect(installation.update).toHaveBeenCalledWith({ channel: "dev" });
  expect(
    (await runCommand(command("rollback"), context, { args: {}, options: {} }))._unsafeUnwrap()
      .message,
  ).toContain("0.1.0");
  const status = (
    await runCommand(command("status"), context, { args: {}, options: {} })
  )._unsafeUnwrap();
  expect(status.data).toMatchObject({ activeVersion: "0.2.0" });
  expect(status.message).toContain("0.1.0");
  expect(status.message).toContain("latest");
  expect(status.message).toContain("PATH");
  (
    await runCommand(command("uninstall"), context, {
      args: {},
      options: { yes: true, purge: true },
    })
  )._unsafeUnwrap();
  expect(installation.uninstall).toHaveBeenCalledWith({ yes: true, purge: true });
  expect(
    (
      await runCommand(command("update"), context, { args: {}, options: { channel: "unknown" } })
    ).isErr(),
  ).toBe(true);
});
