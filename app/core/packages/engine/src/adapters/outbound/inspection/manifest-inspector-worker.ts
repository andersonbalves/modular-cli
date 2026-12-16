import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { validateManifest } from "@modular-cli/sdk";
import { toManifestData } from "../../../domain/discovery/cache-entry.js";
import { entryOfPackage } from "../../../domain/discovery/read-installed.js";

export const INSPECT_RESULT_PREFIX = "__MODULAR_CLI_INSPECT_RESULT__:";

const run = async (): Promise<void> => {
  const packageDir = process.argv[2];
  const packageName = process.argv[3] ?? packageDir ?? "unknown";
  if (!packageDir) {
    process.stdout.write(
      `${INSPECT_RESULT_PREFIX}${JSON.stringify({
        ok: false,
        error: {
          category: "INTERNAL",
          code: "ADDON_LOAD_FAILED",
          message: `Não foi possível carregar o addon ${packageName}.`,
        },
      })}\n`,
    );
    return;
  }

  try {
    const packageJson: unknown = JSON.parse(
      await readFile(join(packageDir, "package.json"), "utf8"),
    );
    const entry = join(packageDir, entryOfPackage(packageJson));
    const loaded = (await import(pathToFileURL(entry).href)) as { default?: unknown };
    const raw = loaded.default;
    const validated = validateManifest(raw);
    if (validated.isErr()) {
      const error = validated.error;
      process.stdout.write(
        `${INSPECT_RESULT_PREFIX}${JSON.stringify({
          ok: false,
          error: {
            category: error.category,
            code: error.code,
            message: error.message,
            ...(error.hint === undefined ? {} : { hint: error.hint }),
            ...(error.details === undefined ? {} : { details: error.details }),
          },
        })}\n`,
      );
      return;
    }

    process.stdout.write(
      `${INSPECT_RESULT_PREFIX}${JSON.stringify({
        ok: true,
        manifest: toManifestData(validated.value, raw),
      })}\n`,
    );
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    process.stdout.write(
      `${INSPECT_RESULT_PREFIX}${JSON.stringify({
        ok: false,
        error: {
          category: "INTERNAL",
          code: "ADDON_LOAD_FAILED",
          message: `Não foi possível carregar o addon ${packageName}.`,
          hint: detail,
        },
      })}\n`,
    );
  }
};

void run();
