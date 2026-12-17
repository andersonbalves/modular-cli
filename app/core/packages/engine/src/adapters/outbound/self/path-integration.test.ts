import { describe, expect, it, vi } from "vitest";
import { configurePath } from "./path-integration.js";

const fixture = () => {
  let profile = "# existing\n";
  const warnings: string[] = [];
  return {
    args: {
      home: "/home/me",
      bin: "/home/me/.modular-cli/bin",
      platform: "linux",
      envPath: "/usr/bin",
      shell: "/bin/bash",
      tty: true,
      readProfile: vi.fn(async () => profile),
      writeProfile: vi.fn(async (_path: string, text: string) => {
        profile = text;
      }),
      addWindowsPath: vi.fn(async () => {}),
      readWindowsPath: vi.fn(async () => ""),
      ask: vi.fn(async () => true),
      stderr: (value: string) => warnings.push(value),
    },
    get profile() {
      return profile;
    },
    warnings,
  };
};

describe("REQ-INSTL-04 PATH setup", () => {
  it("asks once and adds a marked block after consent", async () => {
    const f = fixture();
    await configurePath(f.args);
    expect(f.args.ask).toHaveBeenCalledOnce();
    expect(f.profile).toContain("# >>> modular-cli >>>");
    expect(f.profile).toContain("# existing\n");
    await configurePath(f.args);
    expect(f.args.ask).toHaveBeenCalledOnce();
  });
  it("prints instructions without changing a profile when declined or headless", async () => {
    const f = fixture();
    f.args.ask.mockResolvedValue(false);
    await configurePath(f.args);
    expect(f.profile).toBe("# existing\n");
    expect(f.warnings.join("")).toContain("fish_add_path");
    f.warnings.length = 0;
    await configurePath({ ...f.args, tty: false });
    expect(f.args.ask).toHaveBeenCalledOnce();
    expect(f.warnings.join("")).toContain("bash");
    expect(f.warnings.join("")).toContain("zsh");
  });
  it("avoids a prompt when already on PATH and reports profile failures", async () => {
    const f = fixture();
    await configurePath({ ...f.args, envPath: `/usr/bin:${f.args.bin}` });
    expect(f.args.ask).not.toHaveBeenCalled();
    f.args.writeProfile.mockRejectedValue(new Error("read only"));
    await configurePath(f.args);
    expect(f.warnings.join("")).toContain("Não foi possível alterar");
  });
  it("does not prompt when the Windows user PATH is already configured", async () => {
    const f = fixture();
    f.args.readWindowsPath.mockResolvedValue("C:\\cli home\\bin;C:\\Windows");
    await configurePath({
      ...f.args,
      platform: "win32",
      bin: "C:\\CLI HOME\\bin",
      envPath: "C:\\Windows",
      shell: "",
    });
    expect(f.args.ask).not.toHaveBeenCalled();
    expect(f.args.addWindowsPath).not.toHaveBeenCalled();
  });
  it("updates the Windows user PATH only after consent", async () => {
    const f = fixture();
    await configurePath({
      ...f.args,
      platform: "win32",
      bin: "C:\\cli home\\bin",
      envPath: "C:\\Windows",
      shell: "",
    });
    expect(f.args.addWindowsPath).toHaveBeenCalledWith("C:\\cli home\\bin");
  });
});

it("preserves profile symlinks and file permissions when editing", async () => {
  const { mkdtemp, readFile, rm, stat, symlink, writeFile, lstat } =
    await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { readProfileFile, writeProfileFile } = await import("./path-integration.js");
  const root = await mkdtemp(join(tmpdir(), "profile-path-"));
  try {
    const target = join(root, "private-profile");
    const link = join(root, ".bashrc");
    await writeFile(target, "private\n", { mode: 0o600 });
    await symlink(target, link);
    expect(await readProfileFile(link)).toBe("private\n");
    await writeProfileFile(link, "updated\n");
    expect((await lstat(link)).isSymbolicLink()).toBe(true);
    expect((await stat(target)).mode & 0o777).toBe(0o600);
    expect(await readFile(target, "utf8")).toBe("updated\n");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
