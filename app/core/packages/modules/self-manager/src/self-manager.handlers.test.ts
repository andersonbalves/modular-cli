import { okAsync, type HeadlessOutput } from "@modular-cli/sdk";
import { createTestContext, renderBlocks, runCommand } from "@modular-cli/sdk/testing";
import { describe, expect, it, test, vi } from "vitest";
import { commandsHandler, describeHandler, doctorHandler } from "./self-manager.handlers.js";
import manifest from "./index.js";

const textOf = (output: HeadlessOutput): string =>
  renderBlocks(output.blocks ?? [], { width: 500 });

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
    textOf(
      (
        await runCommand(command("update"), context, { args: {}, options: { channel: "dev" } })
      )._unsafeUnwrap(),
    ),
  ).toContain("0.2.0");
  expect(installation.update).toHaveBeenCalledWith({ channel: "dev" });
  expect(
    textOf(
      (await runCommand(command("rollback"), context, { args: {}, options: {} }))._unsafeUnwrap(),
    ),
  ).toContain("0.1.0");
  const status = (
    await runCommand(command("status"), context, { args: {}, options: {} })
  )._unsafeUnwrap();
  expect(status.data).toMatchObject({ activeVersion: "0.2.0" });
  expect(textOf(status)).toContain("0.1.0");
  expect(textOf(status)).toContain("latest");
  expect(textOf(status)).toContain("PATH");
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

describe("REQ-DIAG-02 self queries", () => {
  it.each([
    [doctorHandler, {}, { kind: "doctor" }],
    [commandsHandler, {}, { kind: "commands" }],
    [describeHandler, { path: ["self", "update"] }, { kind: "describe", path: ["self", "update"] }],
  ])("REQ-DIAG-02 hands the query to the host port", async (handler, args, query) => {
    const run = vi.fn(() => okAsync({ data: null }));
    await handler.execute({ args, options: {} }, { queries: { run } } as never);
    expect(run).toHaveBeenCalledWith(query);
  });
});
