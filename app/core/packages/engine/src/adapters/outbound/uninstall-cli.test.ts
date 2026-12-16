import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { uninstallCli } from "./uninstall-cli.js";

const block = "# >>> modular-cli >>>\nexport PATH='/h/bin':\"$PATH\"\n# <<< modular-cli <<<\n";

async function fixture() {
  const home = await mkdtemp(join(tmpdir(), "uninstall-home-"));
  const userHome = await mkdtemp(join(tmpdir(), "uninstall-user-"));
  for (const dir of ["versions/0.1.0", "bin", "runtime/24.0.0", "addons/current", "state"]) {
    await mkdir(join(home, dir), { recursive: true });
  }
  await writeFile(join(home, "versions", "current"), "0.1.0\n");
  await writeFile(join(home, "bin", "modular-cli"), "shim");
  await writeFile(join(home, "config.yaml"), "cli: {}\n");
  await writeFile(join(home, "state", "addons.json"), "{}");
  await writeFile(join(home, "addons", "current", "keep.txt"), "user addon");
  await writeFile(join(userHome, ".bashrc"), `export A=1\n${block}`);
  return { home, userHome };
}

const deps = (home: string, userHome: string) => ({
  home,
  userHome,
  platform: "linux",
  lockMetadata: {
    pid: process.pid,
    hostname: "test",
    startedAt: "2026-01-01",
    command: "self uninstall",
  },
  filesystemSafe: async () => true,
});

const exists = (path: string) =>
  readFile(path).then(
    () => true,
    () => false,
  );

test("REQ-INSTL-05 requires confirmation and removes nothing without --yes", async () => {
  const { home, userHome } = await fixture();
  try {
    const result = await uninstallCli(deps(home, userHome), { yes: false, purge: false });
    expect(result._unsafeUnwrapErr().code).toBe("CONFIRMATION_REQUIRED");
    expect(await exists(join(home, "versions", "current"))).toBe(true);
    expect(await readFile(join(userHome, ".bashrc"), "utf8")).toContain("modular-cli");
  } finally {
    await rm(home, { recursive: true, force: true });
    await rm(userHome, { recursive: true, force: true });
  }
});

test("REQ-INSTL-05 removes the profile block and CLI binaries but keeps user data", async () => {
  const { home, userHome } = await fixture();
  try {
    const result = await uninstallCli(deps(home, userHome), { yes: true, purge: false });
    expect(result.isOk()).toBe(true);
    expect(await readFile(join(userHome, ".bashrc"), "utf8")).toBe("export A=1\n");
    expect(await exists(join(home, "versions"))).toBe(false);
    expect(await exists(join(home, "bin"))).toBe(false);
    expect(await exists(join(home, "runtime"))).toBe(false);
    expect(await readFile(join(home, "config.yaml"), "utf8")).toBe("cli: {}\n");
    expect(await readFile(join(home, "state", "addons.json"), "utf8")).toBe("{}");
    expect(await readFile(join(home, "addons", "current", "keep.txt"), "utf8")).toBe("user addon");
  } finally {
    await rm(home, { recursive: true, force: true });
    await rm(userHome, { recursive: true, force: true });
  }
});

test("REQ-INSTL-05 --purge removes the whole CLI home", async () => {
  const { home, userHome } = await fixture();
  try {
    expect((await uninstallCli(deps(home, userHome), { yes: true, purge: true })).isOk()).toBe(
      true,
    );
    expect(await exists(join(home, "config.yaml"))).toBe(false);
    expect(await exists(join(home, "addons", "current", "keep.txt"))).toBe(false);
  } finally {
    await rm(home, { recursive: true, force: true });
    await rm(userHome, { recursive: true, force: true });
  }
});

test("REQ-INSTL-05 an unwritable profile fails before anything is removed", async () => {
  const { home, userHome } = await fixture();
  try {
    const result = await uninstallCli(
      {
        ...deps(home, userHome),
        writeProfile: async () => {
          throw new Error("read-only");
        },
      },
      { yes: true, purge: false },
    );
    expect(result._unsafeUnwrapErr().code).toBe("PROFILE_UPDATE_FAILED");
    expect(await exists(join(home, "versions", "current"))).toBe(true);
    expect(await readFile(join(userHome, ".bashrc"), "utf8")).toContain("modular-cli");
  } finally {
    await rm(home, { recursive: true, force: true });
    await rm(userHome, { recursive: true, force: true });
  }
});

test("REQ-INSTL-05 on Windows removes the bin directory from the user PATH before deleting files", async () => {
  const { home, userHome } = await fixture();
  const removed: string[] = [];
  try {
    const result = await uninstallCli(
      {
        ...deps(home, userHome),
        platform: "win32",
        removeWindowsPath: async (bin) => {
          expect(bin).toBe(join(home, "bin"));
          removed.push(bin);
        },
      },
      { yes: true, purge: false },
    );
    expect(result.isOk()).toBe(true);
    expect(removed).toEqual([join(home, "bin")]);
    expect(await exists(join(home, "bin", "modular-cli"))).toBe(false);
    expect(await exists(join(home, "versions", "current"))).toBe(false);
    expect(await exists(join(home, "config.yaml"))).toBe(true);
  } finally {
    await rm(home, { recursive: true, force: true });
    await rm(userHome, { recursive: true, force: true });
  }
});

test("REQ-INSTL-05 on Windows keeps every file when the PATH cannot be updated", async () => {
  const { home, userHome } = await fixture();
  try {
    const result = await uninstallCli(
      {
        ...deps(home, userHome),
        platform: "win32",
        removeWindowsPath: async () => {
          throw new Error("powershell unavailable");
        },
      },
      { yes: true, purge: false },
    );
    expect(result._unsafeUnwrapErr().code).toBe("PATH_UPDATE_FAILED");
    expect(await exists(join(home, "bin", "modular-cli"))).toBe(true);
    expect(await exists(join(home, "versions", "current"))).toBe(true);
  } finally {
    await rm(home, { recursive: true, force: true });
    await rm(userHome, { recursive: true, force: true });
  }
});

test("REQ-INSTL-05 on Linux never touches the Windows PATH", async () => {
  const { home, userHome } = await fixture();
  const removeWindowsPath = async () => {
    throw new Error("must not run on linux");
  };
  try {
    const result = await uninstallCli(
      { ...deps(home, userHome), removeWindowsPath },
      { yes: true, purge: false },
    );
    expect(result.isOk()).toBe(true);
  } finally {
    await rm(home, { recursive: true, force: true });
    await rm(userHome, { recursive: true, force: true });
  }
});
