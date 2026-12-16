import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  cliError,
  err,
  isValidErrorCode,
  ok,
  type CliError,
  type ErrorCode,
  type Result,
} from "@modular-cli/sdk";
import type { ManifestData } from "../../../domain/discovery/cache-entry.js";

const DEFAULT_TIMEOUT_MS = 30_000;
const RESULT_PREFIX = "__MODULAR_CLI_INSPECT_RESULT__:";

export interface InspectManifestInput {
  readonly generationDir: string;
  readonly packageDir: string;
  readonly packageName: string;
  readonly signal?: AbortSignal;
}

export interface ManifestInspector {
  inspect(input: InspectManifestInput): Promise<Result<ManifestData, CliError>>;
}

export interface ManifestInspectorOptions {
  readonly timeoutMs?: number;
  readonly hostParentUrl?: string;
}

interface SerializedError {
  readonly category: CliError["category"];
  readonly code: string;
  readonly message: string;
  readonly hint?: string;
  readonly details?: CliError["details"];
}

const resolveCompiledSibling = (name: string): string => {
  const currentPath = fileURLToPath(import.meta.url);
  const compiledPath = currentPath.endsWith(".ts")
    ? currentPath
        .replace(/\/src\//, "/dist/")
        .replace(/\\src\\/, "\\dist\\")
        .replace(/\.ts$/, ".js")
    : currentPath;
  return fileURLToPath(new URL(`./${name}.js`, pathToFileURL(compiledPath)));
};

const reconstructError = (raw: SerializedError): CliError => {
  const code: ErrorCode = isValidErrorCode(raw.code) ? raw.code : "ADDON_LOAD_FAILED";
  const opts = {
    ...(raw.hint === undefined ? {} : { hint: raw.hint }),
    ...(raw.details === undefined ? {} : { details: raw.details }),
  };
  switch (raw.category) {
    case "VALIDATION":
      return cliError.validation(code, raw.message, opts);
    case "AUTH":
      return cliError.auth(code, raw.message, opts);
    case "NOT_FOUND":
      return cliError.notFound(code, raw.message, opts);
    case "CONFLICT":
      return cliError.conflict(code, raw.message, opts);
    case "NETWORK":
      return cliError.network(code, raw.message, opts);
    case "CANCELLED":
      return cliError.cancelled(raw.message, opts);
    case "INTERNAL":
    default:
      return cliError.internal(code, raw.message, opts);
  }
};

const killChildTree = (child: ChildProcess): void => {
  if (child.pid === undefined) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  try {
    process.kill(-child.pid, "SIGKILL");
  } catch {
    try {
      child.kill("SIGKILL");
    } catch {
      // Already exited
    }
  }
};

/**
 * Inspects a staged addon manifest in a separate Node child process with shared-instance hooks
 * preloaded via `--import` and a 30s timeout (D4, REQ-INST-05).
 */
export const createManifestInspector = (
  options: ManifestInspectorOptions = {},
): ManifestInspector => {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const preloadPath = resolveCompiledSibling("manifest-inspector-preload");
  const workerPath = resolveCompiledSibling("manifest-inspector-worker");
  const hostParentUrl = options.hostParentUrl ?? pathToFileURL(workerPath).href;

  return {
    inspect({ generationDir, packageDir, packageName, signal }) {
      if (signal?.aborted) {
        return Promise.resolve(err(cliError.cancelled()));
      }

      return new Promise((resolveInspect) => {
        const child = spawn(
          process.execPath,
          ["--import", pathToFileURL(preloadPath).href, workerPath, packageDir, packageName],
          {
            cwd: generationDir,
            detached: process.platform !== "win32",
            stdio: ["ignore", "pipe", "pipe"],
            env: {
              ...process.env,
              MODULAR_CLI_INSPECT_HOST_URL: hostParentUrl,
              MODULAR_CLI_INSPECT_GUARDED_ROOT: generationDir,
            },
          },
        );

        let stdout = "";
        let stderr = "";
        let timedOut = false;
        let aborted = false;
        let settled = false;

        const finish = (result: Result<ManifestData, CliError>) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          signal?.removeEventListener("abort", onAbort);
          resolveInspect(result);
        };

        const timer = setTimeout(() => {
          timedOut = true;
          killChildTree(child);
        }, timeoutMs);
        timer.unref();

        const onAbort = () => {
          aborted = true;
          killChildTree(child);
        };
        signal?.addEventListener("abort", onAbort, { once: true });

        child.stdout?.on("data", (chunk: Buffer) => {
          stdout += chunk.toString("utf8");
        });
        child.stderr?.on("data", (chunk: Buffer) => {
          stderr += chunk.toString("utf8");
        });

        child.on("error", (error) => {
          if (aborted) return finish(err(cliError.cancelled()));
          finish(
            err(
              cliError.internal(
                "ADDON_LOAD_FAILED",
                `Não foi possível inspecionar o manifesto de ${packageName}.`,
                { hint: error.message, cause: error },
              ),
            ),
          );
        });

        child.on("close", () => {
          if (aborted) return finish(err(cliError.cancelled()));
          if (timedOut) {
            const trimmedStderr = stderr.trim();
            return finish(
              err(
                cliError.internal(
                  "INSPECTION_TIMEOUT",
                  `O manifesto de ${packageName} não respondeu a tempo.`,
                  {
                    ...(trimmedStderr.length > 0 ? { hint: trimmedStderr } : {}),
                    details: { package: packageName, timeoutMs },
                  },
                ),
              ),
            );
          }

          const lines = stdout.split(/\r?\n/);
          const resultLine = [...lines].reverse().find((line) => line.startsWith(RESULT_PREFIX));
          if (resultLine === undefined) {
            const trimmedStderr = stderr.trim();
            return finish(
              err(
                cliError.internal(
                  "ADDON_LOAD_FAILED",
                  `Não foi possível carregar o addon ${packageName}.`,
                  {
                    ...(trimmedStderr.length > 0 ? { hint: trimmedStderr } : {}),
                    details: { package: packageName },
                  },
                ),
              ),
            );
          }

          try {
            const parsed = JSON.parse(resultLine.slice(RESULT_PREFIX.length)) as
              | { readonly ok: true; readonly manifest: ManifestData }
              | { readonly ok: false; readonly error: SerializedError };
            if (parsed.ok) {
              return finish(ok(parsed.manifest));
            }
            return finish(err(reconstructError(parsed.error)));
          } catch (cause) {
            return finish(
              err(
                cliError.internal(
                  "ADDON_LOAD_FAILED",
                  `Não foi possível carregar o addon ${packageName}.`,
                  { cause, details: { package: packageName } },
                ),
              ),
            );
          }
        });
      });
    },
  };
};
