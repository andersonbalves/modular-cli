import { lstat, readFile, realpath, stat } from "node:fs/promises";
import { basename, posix, win32 } from "node:path";
import { writeFileAtomic } from "../filesystem/atomic-write.js";
import {
  addProfileBlock,
  renderProfileBlock,
  windowsPathCommand,
} from "../../../domain/self/profile-block.js";

type Shell = "bash" | "zsh" | "fish";
export interface PathSetup {
  readonly home: string;
  readonly bin: string;
  readonly platform: string;
  readonly envPath: string;
  readonly shell: string;
  readonly tty: boolean;
  readonly readProfile: (path: string) => Promise<string>;
  readonly writeProfile: (path: string, content: string) => Promise<void>;
  readonly addWindowsPath: (bin: string) => Promise<void>;
  readonly readWindowsPath: () => Promise<string>;
  readonly ask: (bin: string) => Promise<boolean>;
  readonly stderr: (text: string) => void;
}

const instructions = (options: PathSetup): string => {
  if (options.platform === "win32")
    return `Adicione a CLI ao PATH do usuário no PowerShell:\n${windowsPathCommand(options.bin, "add")}\n`;
  const bash = renderProfileBlock("bash", options.bin).split("\n")[1];
  const fish = renderProfileBlock("fish", options.bin).split("\n")[1];
  return `Adicione a CLI ao PATH:\nbash (~/.bashrc): ${bash}\nzsh (~/.zshrc): ${bash}\nfish (~/.config/fish/config.fish): ${fish}\n`;
};

export async function configurePath(options: PathSetup): Promise<void> {
  const windows = options.platform === "win32";
  const paths = windows ? win32 : posix;
  const normalize = (value: string): string =>
    windows ? paths.resolve(value).toLowerCase() : paths.resolve(value);
  if (
    options.envPath
      .split(windows ? ";" : ":")
      .filter(Boolean)
      .some((item) => normalize(item) === normalize(options.bin))
  )
    return;
  if (!options.tty) {
    options.stderr(instructions(options));
    return;
  }
  const rawShell = basename(options.shell);
  const shell: Shell | undefined =
    rawShell === "bash" || rawShell === "zsh" || rawShell === "fish" ? rawShell : undefined;
  if (!windows && shell === undefined) {
    options.stderr(instructions(options));
    return;
  }
  const profile =
    shell === "fish"
      ? paths.join(options.home, ".config", "fish", "config.fish")
      : paths.join(options.home, shell === "zsh" ? ".zshrc" : ".bashrc");
  try {
    if (windows) {
      const userPath = await options.readWindowsPath();
      if (
        userPath
          .split(";")
          .filter(Boolean)
          .some((entry) => normalize(entry) === normalize(options.bin))
      )
        return;
    }
    const text = windows ? "" : await options.readProfile(profile);
    if (!windows && text.includes("# >>> modular-cli >>>")) return;
    if (!(await options.ask(options.bin))) {
      options.stderr(instructions(options));
      return;
    }
    if (windows) await options.addWindowsPath(options.bin);
    else if (shell !== undefined)
      await options.writeProfile(profile, addProfileBlock(text, shell, options.bin));
  } catch {
    options.stderr(
      `Não foi possível alterar ${windows ? "PATH" : profile}.\n${instructions(options)}`,
    );
  }
}

export async function readProfileFile(path: string): Promise<string> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw error;
  }
}

/** Resolve existing symlinks and retain their target's mode. */
export async function writeProfileFile(path: string, content: string): Promise<void> {
  let target: string;
  let mode: number;
  try {
    target = await realpath(path);
    mode = (await stat(target)).mode & 0o777;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    try {
      await lstat(path);
      throw new Error(`Profile is a dangling symlink: ${path}`);
    } catch (entryError) {
      if ((entryError as NodeJS.ErrnoException).code !== "ENOENT") throw entryError;
    }
    target = path;
    mode = 0o600;
  }
  await writeFileAtomic(target, content, { mode });
}
