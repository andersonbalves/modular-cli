import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import type { ScaffoldFile } from "@modular-cli/module-api";

/**
 * Writes a scaffolded addon project into `dir`, refusing any existing non-empty directory
 * with `CONFLICT/TARGET_NOT_EMPTY` and never overwriting existing files (D11, REQ-SCAF-03).
 */
export const writeScaffoldProject = async (
  dir: string,
  files: readonly ScaffoldFile[],
): Promise<Result<void, CliError>> => {
  const targetDir = resolve(dir);

  try {
    const info = await stat(targetDir);
    if (!info.isDirectory()) {
      return err(
        cliError.conflict("TARGET_NOT_EMPTY", `O diretório ${dir} não está vazio.`, {
          details: { dir },
        }),
      );
    }
    const entries = await readdir(targetDir);
    if (entries.length > 0) {
      return err(
        cliError.conflict("TARGET_NOT_EMPTY", `O diretório ${dir} não está vazio.`, {
          details: { dir },
        }),
      );
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      return err(
        cliError.internal("CLI_HOME_UNAVAILABLE", `Não foi possível acessar ${dir}.`, {
          cause: error,
          details: { dir },
        }),
      );
    }
  }

  for (const file of files) {
    const destination = resolve(targetDir, file.path);
    const rel = relative(targetDir, destination);
    if (rel.startsWith("..") || isAbsolute(rel)) {
      return err(
        cliError.validation(
          "INVALID_SCAFFOLD_PATH",
          `Caminho inválido no template: ${file.path}.`,
          { details: { path: file.path } },
        ),
      );
    }
  }

  await mkdir(targetDir, { recursive: true });
  for (const file of files) {
    const destination = resolve(targetDir, file.path);
    await mkdir(dirname(destination), { recursive: true });
    await writeFile(destination, file.content, "utf8");
  }

  return ok(undefined);
};
