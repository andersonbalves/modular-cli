import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ok } from "@modular-cli/sdk";
import { expect, test } from "vitest";
import type { NpmClient } from "../../../../adapters/outbound/registry/npm-client.js";
import { updateCli } from "./self-update.flow.js";

test("REQ-UPD-01 installs and verifies before switching, and cleans up a failed update", async () => {
  const home = await mkdtemp(join(tmpdir(), "self-update-"));
  try {
    const versions = join(home, "versions");
    await mkdir(join(versions, "0.1.0"), { recursive: true });
    await writeFile(join(versions, "current"), "0.1.0\n");
    await writeFile(
      join(versions, "0.1.0", "version.json"),
      JSON.stringify({ nodeVersion: "26.15.0", entry: "/old" }),
    );
    const npm: NpmClient = {
      view: async () => ok({ version: "0.2.0" }),
      install: async (directory) => {
        const cli = join(directory, "node_modules", "@modular-cli", "cli");
        const runtime = join(directory, "node_modules", "@modular-cli", "runtime-linux-x64");
        await mkdir(join(cli, "dist"), { recursive: true });
        await mkdir(join(runtime, "bin"), { recursive: true });
        await writeFile(
          join(cli, "package.json"),
          JSON.stringify({ version: "0.2.0", modularCli: { nodeVersion: "26.15.0" } }),
        );
        await writeFile(join(cli, "dist", "bin.js"), "fixture");
        await writeFile(join(runtime, "runtime.json"), JSON.stringify({ nodeVersion: "26.15.0" }));
        await writeFile(join(runtime, "bin", "node"), "fixture");
        return ok(undefined);
      },
      uninstall: async () => ok(undefined),
      rebuild: async () => ok(undefined),
    };
    const deps = {
      home,
      platform: "linux",
      arch: "x64",
      npm,
      lockMetadata: {
        pid: process.pid,
        hostname: "test",
        startedAt: "2026-01-01",
        command: "self update",
      },
      filesystemSafe: async () => true,
      verify: async () => false,
    };
    const failed = await updateCli(deps, {});
    expect(failed._unsafeUnwrapErr().code).toBe("UPDATE_VERIFICATION_FAILED");
    expect((await readFile(join(versions, "current"), "utf8")).trim()).toBe("0.1.0");
    await expect(readFile(join(versions, "0.2.0.tmp", "package.json"))).rejects.toThrow();
    const updated = await updateCli({ ...deps, verify: async () => true }, {});
    expect(updated._unsafeUnwrap()).toEqual({ version: "0.2.0", upToDate: false });
    expect((await readFile(join(versions, "current"), "utf8")).trim()).toBe("0.2.0");
    expect(
      JSON.parse(await readFile(join(versions, "0.2.0", "version.json"), "utf8")).previous,
    ).toBe("0.1.0");
    expect(
      (await updateCli({ ...deps, verify: async () => true }, {}))._unsafeUnwrap().upToDate,
    ).toBe(true);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("REQ-UPD-02/06 rejects concurrent updates and preserves the pointer on registry failures", async () => {
  const { takeLock } = await import("../../../../adapters/outbound/filesystem/lock-file.js");
  const { cliError, err } = await import("@modular-cli/sdk");
  const home = await mkdtemp(join(tmpdir(), "self-update-errors-"));
  try {
    await mkdir(join(home, "versions"), { recursive: true });
    await writeFile(join(home, "versions", "current"), "0.1.0\n");
    const metadata = {
      pid: process.pid,
      hostname: "test",
      startedAt: "2026-01-01",
      command: "self update",
    };
    const safe = async () => true;
    const npm: NpmClient = {
      view: async () => err(cliError.network("REGISTRY_UNAVAILABLE", "offline")),
      install: async () => ok(undefined),
      uninstall: async () => ok(undefined),
      rebuild: async () => ok(undefined),
    };
    const deps = {
      home,
      platform: "linux",
      arch: "x64",
      npm,
      lockMetadata: metadata,
      filesystemSafe: safe,
      verify: async () => true,
    };
    const held = (
      await takeLock(join(home, "locks", "self-update.lock"), metadata, { filesystemSafe: safe })
    )._unsafeUnwrap();
    expect((await updateCli(deps, {}))._unsafeUnwrapErr().code).toBe("OPERATION_IN_PROGRESS");
    await held.release();
    expect((await updateCli(deps, {}))._unsafeUnwrapErr().code).toBe("REGISTRY_UNAVAILABLE");
    const missing = {
      ...npm,
      view: async () =>
        err(cliError.internal("NPM_FAILED", "missing", { details: { npmCode: "E404" } })),
    };
    expect(
      (await updateCli({ ...deps, npm: missing }, { version: "9.9.9" }))._unsafeUnwrapErr().code,
    ).toBe("VERSION_NOT_FOUND");
    expect((await readFile(join(home, "versions", "current"), "utf8")).trim()).toBe("0.1.0");
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("REQ-UPD-01 can target an already installed version without deleting it", async () => {
  const home = await mkdtemp(join(tmpdir(), "self-update-existing-"));
  try {
    const versions = join(home, "versions");
    for (const version of ["0.1.0", "0.2.0"]) {
      const directory = join(versions, version);
      await mkdir(join(directory, "node_modules", "@modular-cli", "cli", "dist"), {
        recursive: true,
      });
      await writeFile(
        join(directory, "version.json"),
        JSON.stringify({
          nodeVersion: "26.15.0",
          entry: join(directory, "node_modules", "@modular-cli", "cli", "dist", "bin.js"),
        }),
      );
      await writeFile(
        join(directory, "node_modules", "@modular-cli", "cli", "dist", "bin.js"),
        "fixture",
      );
    }
    await writeFile(join(versions, "current"), "0.2.0\n");
    const npm: NpmClient = {
      view: async () => ok({ version: "0.1.0" }),
      install: async (directory) => {
        const cli = join(directory, "node_modules", "@modular-cli", "cli");
        const runtime = join(directory, "node_modules", "@modular-cli", "runtime-linux-x64");
        await mkdir(join(cli, "dist"), { recursive: true });
        await mkdir(join(runtime, "bin"), { recursive: true });
        await writeFile(
          join(cli, "package.json"),
          JSON.stringify({ version: "0.1.0", modularCli: { nodeVersion: "26.15.0" } }),
        );
        await writeFile(join(cli, "dist", "bin.js"), "fixture");
        await writeFile(join(runtime, "runtime.json"), JSON.stringify({ nodeVersion: "26.15.0" }));
        await writeFile(join(runtime, "bin", "node"), "fixture");
        return ok(undefined);
      },
      uninstall: async () => ok(undefined),
      rebuild: async () => ok(undefined),
    };
    const deps = {
      home,
      platform: "linux",
      arch: "x64",
      npm,
      lockMetadata: {
        pid: process.pid,
        hostname: "test",
        startedAt: "2026-01-01",
        command: "self update",
      },
      filesystemSafe: async () => true,
      verify: async () => true,
    };
    expect((await updateCli(deps, { version: "0.1.0" })).isOk()).toBe(true);
    expect((await readFile(join(versions, "current"), "utf8")).trim()).toBe("0.1.0");
    expect(
      JSON.parse(await readFile(join(versions, "0.1.0", "version.json"), "utf8")).previous,
    ).toBe("0.2.0");
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

async function fixtureInstall(directory: string, version: string): Promise<void> {
  const cli = join(directory, "node_modules", "@modular-cli", "cli");
  const runtime = join(directory, "node_modules", "@modular-cli", "runtime-linux-x64");
  await mkdir(join(cli, "dist"), { recursive: true });
  await mkdir(join(runtime, "bin"), { recursive: true });
  await writeFile(
    join(cli, "package.json"),
    JSON.stringify({ version, modularCli: { nodeVersion: "26.15.0" } }),
  );
  await writeFile(join(cli, "dist", "bin.js"), "fixture");
  await writeFile(join(runtime, "runtime.json"), JSON.stringify({ nodeVersion: "26.15.0" }));
  await writeFile(join(runtime, "bin", "node"), "fixture");
}

async function fixtureHome(active: string): Promise<string> {
  const home = await mkdtemp(join(tmpdir(), "self-update-fixture-"));
  const directory = join(home, "versions", active);
  await mkdir(directory, { recursive: true });
  await writeFile(
    join(directory, "version.json"),
    JSON.stringify({ nodeVersion: "26.15.0", entry: "/old", channel: "latest" }),
  );
  await writeFile(join(home, "versions", "current"), `${active}\n`);
  return home;
}

test("REQ-UPD-02 a staging directory left by a killed download is removed by the next update", async () => {
  const home = await fixtureHome("0.1.0");
  try {
    const leftover = join(home, "versions", "0.3.0.tmp");
    await mkdir(join(leftover, "node_modules"), { recursive: true });
    await writeFile(join(leftover, "node_modules", "partial.js"), "partial");
    const npm: NpmClient = {
      view: async () => ok({ version: "0.2.0" }),
      install: async (directory) => {
        await fixtureInstall(directory, "0.2.0");
        return ok(undefined);
      },
      uninstall: async () => ok(undefined),
      rebuild: async () => ok(undefined),
    };
    const result = await updateCli(
      {
        home,
        platform: "linux",
        arch: "x64",
        npm,
        lockMetadata: {
          pid: process.pid,
          hostname: "test",
          startedAt: "2026-01-01",
          command: "self update",
        },
        filesystemSafe: async () => true,
        verify: async () => true,
      },
      {},
    );
    expect(result._unsafeUnwrap()).toEqual({ version: "0.2.0", upToDate: false });
    await expect(readFile(join(leftover, "node_modules", "partial.js"))).rejects.toThrow();
    expect((await readFile(join(home, "versions", "current"), "utf8")).trim()).toBe("0.2.0");
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("REQ-UPD-04 a version leased by a running command survives later updates until released", async () => {
  const { takeLock } = await import("../../../../adapters/outbound/filesystem/lock-file.js");
  const home = await fixtureHome("0.1.0");
  try {
    const metadata = {
      pid: process.pid,
      hostname: "test",
      startedAt: "2026-01-01",
      command: "modular-cli run",
    };
    const lease = (
      await takeLock(join(home, "locks", "version-0.1.0.lease"), metadata, {
        filesystemSafe: async () => true,
      })
    )._unsafeUnwrap();
    let next = "0.2.0";
    const npm: NpmClient = {
      view: async () => ok({ version: next }),
      install: async (directory) => {
        await fixtureInstall(directory, next);
        return ok(undefined);
      },
      uninstall: async () => ok(undefined),
      rebuild: async () => ok(undefined),
    };
    const deps = {
      home,
      platform: "linux",
      arch: "x64",
      npm,
      lockMetadata: { ...metadata, command: "self update" },
      filesystemSafe: async () => true,
      verify: async () => true,
    };
    expect((await updateCli(deps, {})).isOk()).toBe(true);
    next = "0.3.0";
    expect((await updateCli(deps, {})).isOk()).toBe(true);
    expect((await readFile(join(home, "versions", "current"), "utf8")).trim()).toBe("0.3.0");
    await expect(readFile(join(home, "versions", "0.1.0", "version.json"))).resolves.toBeDefined();
    await lease.release();
    next = "0.4.0";
    expect((await updateCli(deps, {})).isOk()).toBe(true);
    await expect(readFile(join(home, "versions", "0.1.0", "version.json"))).rejects.toThrow();
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
