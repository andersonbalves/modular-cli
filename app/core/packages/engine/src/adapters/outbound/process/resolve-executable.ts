import { access, constants, stat } from "node:fs/promises";
import { delimiter, join } from "node:path";

export interface ResolveOptions {
  /** The host environment, read once by the shell. */
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly platform?: NodeJS.Platform;
}

const isExecutableFile = async (file: string, platform: NodeJS.Platform): Promise<boolean> => {
  try {
    if (!(await stat(file)).isFile()) return false;
    await access(file, platform === "win32" ? constants.F_OK : constants.X_OK);
    return true;
  } catch {
    return false;
  }
};

/** Finds `name` on `PATH`, honouring `PATHEXT` on Windows; `undefined` when it is not there. */
export const resolveExecutable = async (
  name: string,
  options: ResolveOptions,
): Promise<string | undefined> => {
  const platform = options.platform ?? process.platform;
  const pathValue = options.env["PATH"] ?? options.env["Path"] ?? "";
  const extensions =
    platform === "win32"
      ? ["", ...(options.env["PATHEXT"] ?? ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean)]
      : [""];
  for (const directory of pathValue.split(delimiter).filter(Boolean)) {
    for (const extension of extensions) {
      const candidate = join(directory, name + extension);
      if (await isExecutableFile(candidate, platform)) return candidate;
    }
  }
  return undefined;
};
