import { spawn, type ChildProcess } from "node:child_process";
import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";

export interface NpmCallOptions {
  readonly registry?: string;
  readonly signal?: AbortSignal;
  /** Keep the caller's OS lock open in this subprocess if the caller is killed. */
  readonly lockFd?: number;
}

export interface NpmClient {
  view(
    packageName: string,
    selector: string,
    options?: NpmCallOptions,
  ): Promise<Result<unknown, CliError>>;
  install(
    generationDir: string,
    specs: readonly string[],
    options?: NpmCallOptions,
  ): Promise<Result<void, CliError>>;
  uninstall(
    generationDir: string,
    packageNames: readonly string[],
    options?: NpmCallOptions,
  ): Promise<Result<void, CliError>>;
  rebuild(
    generationDir: string,
    packageNames: readonly string[],
    options?: NpmCallOptions,
  ): Promise<Result<void, CliError>>;
}

export interface NpmClientOptions {
  readonly npmBin?: string;
  readonly npmArgs?: readonly string[];
  readonly env?: NodeJS.ProcessEnv;
}

const NETWORK_ERROR_PATTERN =
  /\b(ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ENETUNREACH|EHOSTUNREACH|ECONNRESET|ERR_SOCKET_TIMEOUT)\b/i;

const NPM_CODE_PATTERN =
  /\b(E404|E401|E403|EINTEGRITY|ETARGET|EBADPLATFORM|EUNSUPPORTEDPROTOCOL)\b/;

const lastOutputLines = (output: string, maxLines = 8): string => {
  const lines = output
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0);
  return lines.slice(-maxLines).join("\n");
};

/** Maps npm process failure output into a typed `CliError` (D6, REQ-INST-13). */
export const mapNpmFailure = (
  operation: string,
  exitCode: number | null,
  stderr: string,
  stdout: string,
): CliError => {
  const combined = `${stderr}\n${stdout}`;
  if (NETWORK_ERROR_PATTERN.test(combined)) {
    return cliError.network("REGISTRY_UNAVAILABLE", "Não foi possível acessar o registry.", {
      hint: "Verifique sua conexão, VPN e ~/.npmrc.",
    });
  }
  const codeMatch = NPM_CODE_PATTERN.exec(combined);
  const tail = lastOutputLines(stderr.trim().length > 0 ? stderr : stdout);
  return cliError.internal("NPM_FAILED", `O npm falhou ao ${operation}.`, {
    ...(tail.length > 0 ? { hint: tail } : {}),
    details: {
      ...(exitCode === null ? {} : { exitCode }),
      ...(codeMatch?.[1] === undefined ? {} : { npmCode: codeMatch[1] }),
    },
  });
};

const killProcessGroup = (child: ChildProcess): void => {
  if (child.pid === undefined) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    // Process group may already have exited
  }
  const pid = child.pid;
  const forceTimer = setTimeout(() => {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      // Already exited
    }
  }, 500);
  forceTimer.unref();
};

const scopesOf = (items: readonly string[]): readonly string[] => {
  const scopes = new Set<string>();
  for (const item of items) {
    if (item.startsWith("@")) {
      const slash = item.indexOf("/");
      if (slash > 1) scopes.add(item.slice(0, slash));
    }
  }
  return [...scopes];
};

const registryArgs = (registry?: string, targets: readonly string[] = []): readonly string[] => {
  if (registry === undefined || registry.length === 0) return [];
  return [
    "--registry",
    registry,
    ...scopesOf(targets).map((scope) => `--${scope}:registry=${registry}`),
  ];
};

/**
 * Spawns npm with the user's own configuration (never setting `--userconfig`),
 * `--ignore-scripts` for install/uninstall, and process-group abort handling (D6, REQ-INST-13/14).
 */
export const createNpmClient = (clientOptions: NpmClientOptions = {}): NpmClient => {
  const npmBin = clientOptions.npmBin ?? (process.platform === "win32" ? "npm.cmd" : "npm");
  const baseEnv = clientOptions.env;

  const runNpm = (
    operation: string,
    args: readonly string[],
    options: NpmCallOptions = {},
  ): Promise<Result<{ readonly stdout: string; readonly stderr: string }, CliError>> => {
    if (options.signal?.aborted) {
      return Promise.resolve(err(cliError.cancelled()));
    }

    return new Promise((resolveRun) => {
      const child = spawn(npmBin, [...(clientOptions.npmArgs ?? []), ...args], {
        env: baseEnv ?? process.env,
        detached: process.platform !== "win32",
        stdio:
          options.lockFd === undefined
            ? ["ignore", "pipe", "pipe"]
            : ["ignore", "pipe", "pipe", options.lockFd],
      });

      let stdout = "";
      let stderr = "";
      let aborted = false;
      let settled = false;

      const finish = (
        result: Result<{ readonly stdout: string; readonly stderr: string }, CliError>,
      ) => {
        if (settled) return;
        settled = true;
        options.signal?.removeEventListener("abort", onAbort);
        resolveRun(result);
      };

      const onAbort = () => {
        aborted = true;
        killProcessGroup(child);
      };
      options.signal?.addEventListener("abort", onAbort, { once: true });

      child.stdout?.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
      });
      child.stderr?.on("data", (chunk: Buffer) => {
        stderr += chunk.toString("utf8");
      });

      child.on("error", (error) => {
        if (aborted) {
          finish(err(cliError.cancelled()));
          return;
        }
        finish(
          err(
            cliError.internal("NPM_FAILED", `O npm falhou ao ${operation}.`, {
              hint: error.message,
              cause: error,
            }),
          ),
        );
      });

      child.on("close", (code) => {
        if (aborted) {
          finish(err(cliError.cancelled()));
          return;
        }
        if (code === 0) {
          finish(ok({ stdout, stderr }));
          return;
        }
        finish(err(mapNpmFailure(operation, code, stderr, stdout)));
      });
    });
  };

  return {
    async view(packageName, selector, options) {
      const args = [
        "view",
        `${packageName}@${selector}`,
        "version",
        "peerDependencies",
        "--json",
        ...registryArgs(options?.registry, [packageName]),
      ];
      const result = await runNpm(`consultar ${packageName}`, args, options);
      if (result.isErr()) return err(result.error);
      const trimmed = result.value.stdout.trim();
      if (trimmed.length === 0) return ok([]);
      try {
        return ok(JSON.parse(trimmed) as unknown);
      } catch (error) {
        return err(
          cliError.internal(
            "NPM_FAILED",
            `O npm retornou JSON inválido ao consultar ${packageName}.`,
            {
              hint: lastOutputLines(trimmed),
              cause: error,
            },
          ),
        );
      }
    },

    async install(generationDir, specs, options) {
      const args = [
        "install",
        ...specs,
        "--prefix",
        generationDir,
        "--ignore-scripts",
        "--legacy-peer-deps",
        "--save-exact",
        "--no-audit",
        "--no-fund",
        ...registryArgs(options?.registry, specs),
      ];
      const result = await runNpm("instalar", args, options);
      return result.map(() => undefined);
    },

    async uninstall(generationDir, packageNames, options) {
      const args = [
        "uninstall",
        ...packageNames,
        "--prefix",
        generationDir,
        "--ignore-scripts",
        "--legacy-peer-deps",
        "--no-audit",
        "--no-fund",
        ...registryArgs(options?.registry, packageNames),
      ];
      const result = await runNpm("remover", args, options);
      return result.map(() => undefined);
    },

    async rebuild(generationDir, packageNames, options) {
      const args = ["rebuild", ...packageNames, "--prefix", generationDir, "--foreground-scripts"];
      const result = await runNpm("executar scripts de instalação", args, options);
      return result.map(() => undefined);
    },
  };
};
