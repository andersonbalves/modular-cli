import type { HostQuery } from "@modular-cli/module-api";
import { cliError, err, errAsync, ok, okAsync, type ExecutionEnv } from "@modular-cli/sdk";
import type { BootResult, CommandNode, Engine, FlushResult, RunOutcome } from "@modular-cli/engine";
import { describe, expect, test } from "vitest";
import { createCli, type CliRuntime, type GroupSelectorRequest } from "./create-cli.js";

const source = {
  kind: "installed",
  packageName: "@acme/skills",
  addonId: "skills",
  origin: "registry",
  trustTier: "official",
  declared: {},
  effective: { auth: false, env: [] },
  aboveCeiling: [],
  manifest: {
    id: "skills",
    apiVersion: 1,
    description: "d",
    commands: [],
    permissions: {},
    configFields: [],
  },
  enabled: true,
  cache: { status: "valid" },
} as never;

const command = (path: string[], summary = "S") => ({
  source,
  data: { path, summary, args: [], options: [{ name: "all", type: "boolean" as const }] },
});

const tree: CommandNode[] = [
  {
    segment: "skills",
    children: [
      { segment: "list", command: command(["skills", "list"]), children: [] },
      { segment: "fail", command: command(["skills", "fail"]), children: [] },
    ],
  },
];

const bootResult = (warnings: BootResult["warnings"] = []): BootResult =>
  ({
    tree,
    warnings,
    settings: { theme: "dark", telemetryEnabled: false, showFarewell: false },
  }) as never;

interface Harness {
  readonly out: string[];
  readonly errs: string[];
  readonly runs: { env: ExecutionEnv; theme: string; verbose: boolean; path: readonly string[] }[];
  readonly selector: GroupSelectorRequest[];
  readonly queries: HostQuery[];
  /** Writes and flushes, in the order they happened. */
  readonly timeline: string[];
  readonly cli: ReturnType<typeof createCli>;
}

const harness = (
  options: {
    engine?: Partial<Engine>;
    outcome?: (path: readonly string[]) => RunOutcome;
    warnings?: BootResult["warnings"];
    tty?: boolean;
    columns?: number;
    colorDepth?: number;
    env?: Record<string, string>;
    withSelector?: boolean;
    selectorCode?: number;
    flush?: () => Promise<FlushResult>;
    onFlush?: (options: { readonly debug: boolean }) => void;
  } = {},
): Harness => {
  const out: string[] = [];
  const errs: string[] = [];
  const runs: Harness["runs"] = [];
  const selector: GroupSelectorRequest[] = [];
  const timeline: string[] = [];
  const queries: HostQuery[] = [];
  const engine: Engine = {
    hostQuery: ({ query }) => {
      queries.push(query);
      timeline.push("query");
      return (
        query.kind === "describe"
          ? errAsync(cliError.notFound("COMMAND_NOT_FOUND", "Comando não encontrado."))
          : okAsync({
              data: { checks: [] },
              blocks: [{ kind: "status", level: "success", text: "Saudável." }],
            })
      ) as never;
    },
    flushTelemetry: async (_boot, flushOptions) => {
      timeline.push("flush");
      options.onFlush?.(flushOptions ?? { debug: false });
      return (await options.flush?.()) ?? { kind: "nothing" };
    },
    boot: () => ({ isErr: () => false, value: bootResult(options.warnings) }) as never,
    runCommand: async (input) => {
      runs.push({
        env: input.env,
        theme: input.theme,
        verbose: input.verbose,
        path: input.commandPath,
      });
      return (
        options.outcome?.(input.commandPath) ?? {
          kind: "output",
          source: "skills",
          result: ok({
            data: { n: 1 },
            blocks: [{ kind: "status", level: "success", text: "Feito." }],
          }),
          exitCode: 0,
        }
      );
    },
    ...options.engine,
  };
  const runtime: CliRuntime = {
    engine,
    version: "1.2.3",
    sdkVersion: "0.1.0",
    writers: {
      stdout: (t) => (out.push(t), timeline.push("stdout")),
      stderr: (t) => (errs.push(t), timeline.push("stderr")),
    },
    stdinIsTty: options.tty ?? false,
    stdoutIsTty: options.tty ?? false,
    ...(options.columns === undefined ? {} : { stdoutColumns: options.columns }),
    stdoutColorDepth: options.colorDepth ?? 1,
    env: options.env ?? {},
    cwd: "/work",
    platform: "linux",
    ...(options.withSelector === true
      ? {
          openGroupSelector: async (request: GroupSelectorRequest) => {
            selector.push(request);
            return options.selectorCode ?? 0;
          },
        }
      : {}),
  };
  return { out, errs, runs, queries, selector, timeline, cli: createCli(runtime) };
};

const signal = new AbortController().signal;

describe("REQ-CMD-06 human output", () => {
  test("success writes the message to stdout, exit 0", async () => {
    const h = harness();
    expect(await h.cli.run(["skills", "list"], signal)).toBe(0);
    expect(h.out.join("")).toBe("✔ Sucesso: Feito.\n");
    expect(h.errs).toEqual([]);
  });

  test("failure with hint writes category, message and hint to stderr, nothing on stdout, exit 4", async () => {
    const failure = err(
      cliError.notFound("SKILL_NOT_FOUND", "Skill não encontrada.", { hint: "Use list." }),
    );
    const h = harness({
      outcome: () => ({ kind: "output", source: "skills", result: failure, exitCode: 4 }),
    });
    expect(await h.cli.run(["skills", "fail"], signal)).toBe(4);
    expect(h.out).toEqual([]);
    expect(h.errs.join("")).toBe("✖ [NOT_FOUND] Skill não encontrada.\n  Dica: Use list.\n");
  });
});

describe("REQ-PRES-04 color and width of human output", () => {
  const ESC = String.fromCharCode(27);

  test("a color terminal gets themed output, `NO_COLOR` and a pipe get none", async () => {
    const colored = harness({ tty: true, colorDepth: 8 });
    await colored.cli.run(["skills", "list"], signal);
    expect(colored.out.join("")).toContain(ESC);

    const noColor = harness({ tty: true, colorDepth: 8, env: { NO_COLOR: "1" } });
    await noColor.cli.run(["skills", "list"], signal);
    expect(noColor.out.join("")).toBe("✔ Sucesso: Feito.\n");

    const piped = harness({ colorDepth: 8 });
    await piped.cli.run(["skills", "list"], signal);
    expect(piped.out.join("")).not.toContain(ESC);
  });

  test("the theme flag reaches host queries and the width of the terminal bounds every line", async () => {
    const h = harness({ tty: true, colorDepth: 8, columns: 20 });
    await h.cli.run(["--theme", "light", "self", "doctor"], signal);
    for (const line of h.out.join("").split("\n")) {
      expect(line.replaceAll(new RegExp(`${ESC}\\[[0-9;]*m`, "gu"), "").length).toBeLessThanOrEqual(
        20,
      );
    }
  });
});

describe("REQ-CMD-07 JSON", () => {
  test("one success envelope and nothing else on stdout; global flag after the path", async () => {
    const h = harness();
    expect(await h.cli.run(["skills", "list", "--json"], signal)).toBe(0);
    expect(h.out).toHaveLength(1);
    expect(JSON.parse(h.out[0]!)).toEqual({
      schemaVersion: 1,
      ok: true,
      data: { n: 1 },
    });
  });

  test("failure envelope carries the addon as source", async () => {
    const failure = err(cliError.notFound("SKILL_NOT_FOUND", "x"));
    const h = harness({
      outcome: () => ({ kind: "output", source: "skills", result: failure, exitCode: 4 }),
    });
    expect(await h.cli.run(["--json", "skills", "fail"], signal)).toBe(4);
    expect(JSON.parse(h.out[0]!)).toMatchObject({
      ok: false,
      error: { category: "NOT_FOUND", source: "skills" },
    });
    expect(h.errs).toEqual([]);
  });

  test("usage error with --json is a VALIDATION envelope from host, exit 2", async () => {
    const h = harness();
    expect(await h.cli.run(["skills", "list", "--json", "--unknown"], signal)).toBe(2);
    expect(JSON.parse(h.out.join(""))).toMatchObject({
      schemaVersion: 1,
      ok: false,
      error: { category: "VALIDATION", code: "INVALID_USAGE", source: "host" },
    });
    expect(h.out).toHaveLength(1);
  });

  test("usage error without --json is on stderr, exit 2", async () => {
    const h = harness();
    expect(await h.cli.run(["skills", "zzz"], signal)).toBe(2);
    expect(h.out).toEqual([]);
    expect(h.errs.join("")).toContain("✖ [VALIDATION] Comando desconhecido 'zzz'.");
  });

  test("a malformed --theme is a usage error", async () => {
    const h = harness();
    expect(await h.cli.run(["--theme"], signal)).toBe(2);
    expect(h.errs.join("")).toContain("A opção --theme requer um valor.");
  });

  test("warnings go to stderr, keeping stdout a single document", async () => {
    const h = harness({ warnings: [{ code: "ADDON_BLOCKED", message: "bloqueado" }] });
    expect(await h.cli.run(["skills", "list", "--json"], signal)).toBe(0);
    expect(h.errs.join("")).toBe("⚠ [ADDON_BLOCKED] bloqueado\n");
    expect(h.out).toHaveLength(1);
    expect(() => JSON.parse(h.out[0]!)).not.toThrow();
  });
});

describe("REQ-CMD-05/08 environment and exit codes", () => {
  test("the env is computed from TTY, CI and flags and reaches the engine", async () => {
    const h = harness({ tty: true, env: { CI: "0" } });
    await h.cli.run(["skills", "list", "--no-tui", "--verbose", "--theme", "light"], signal);
    expect(h.runs[0]).toMatchObject({
      env: { isTty: true, isCi: false, jsonOutput: false, forceNoTui: true, simulateTui: false },
      theme: "light",
      verbose: true,
      path: ["skills", "list"],
    });
  });

  test("the theme falls back to config.yaml", async () => {
    const h = harness();
    await h.cli.run(["skills", "list"], signal);
    expect(h.runs[0]!.theme).toBe("dark");
  });

  test("a TUI outcome returns the view's exit code and writes nothing", async () => {
    const h = harness({ outcome: () => ({ kind: "tui", source: "skills", exitCode: 5 }) });
    expect(await h.cli.run(["skills", "list"], signal)).toBe(5);
    expect(h.out).toEqual([]);
    expect(h.errs).toEqual([]);
  });

  test("--version prints the version and exits 0", async () => {
    const h = harness();
    expect(await h.cli.run(["--version"], signal)).toBe(0);
    expect(h.out.join("").trim()).toBe("1.2.3");
  });
});

describe("REQ-CMD-04 root and groups", () => {
  test("no TTY: the root prints help, exit 0", async () => {
    const h = harness({ withSelector: true });
    expect(await h.cli.run([], signal)).toBe(0);
    expect(h.out.join("")).toContain("Comandos:");
    expect(h.selector).toEqual([]);
  });

  test("CI with a TTY prints help too", async () => {
    const h = harness({ tty: true, env: { CI: "true" }, withSelector: true });
    expect(await h.cli.run(["skills"], signal)).toBe(0);
    expect(h.out.join("")).toContain("list");
    expect(h.selector).toEqual([]);
  });

  test("--json prints help instead of opening the selector", async () => {
    const h = harness({ tty: true, withSelector: true });
    expect(await h.cli.run(["--json"], signal)).toBe(0);
    expect(h.selector).toEqual([]);
  });

  test("interactive: the selector opens with the group path and its exit code is the process's", async () => {
    const h = harness({ tty: true, withSelector: true, selectorCode: 130 });
    expect(await h.cli.run(["skills"], signal)).toBe(130);
    expect(h.selector[0]).toMatchObject({ path: ["skills"], theme: "dark" });
    expect(h.out).toEqual([]);
  });

  test("--simulate-tui opens the selector without a terminal", async () => {
    const h = harness({ withSelector: true });
    await h.cli.run(["--simulate-tui"], signal);
    expect(h.selector).toHaveLength(1);
  });

  test("the selector's runPath runs a chosen command through the normal flow", async () => {
    const h = harness({ tty: true, withSelector: true });
    await h.cli.run([], signal);
    const code = await h.selector[0]!.runPath(["skills", "list"]);
    expect(code).toBe(0);
    expect(h.runs.map((run) => run.path)).toEqual([["skills", "list"]]);
    expect(h.out.join("")).toBe("✔ Sucesso: Feito.\n");
  });
});

describe("REQ-EXEC-07 host failure", () => {
  test("a boot failure is written as a host failure with its exit code", async () => {
    const h = harness({
      engine: {
        boot: () =>
          ({
            isErr: () => true,
            error: cliError.internal("CLI_HOME_UNAVAILABLE", "sem home"),
          }) as never,
      },
    });
    expect(await h.cli.run(["skills", "list", "--json"], signal)).toBe(1);
    expect(JSON.parse(h.out[0]!)).toMatchObject({
      ok: false,
      error: { code: "CLI_HOME_UNAVAILABLE", source: "host" },
    });
  });

  test("an exception anywhere becomes UNEXPECTED_FAILURE from host, exit 1, with no stack", async () => {
    const h = harness({
      engine: {
        runCommand: () => {
          throw new Error("kaboom at /secret/path");
        },
      },
    });
    expect(await h.cli.run(["skills", "list", "--json"], signal)).toBe(1);
    const text = h.out.join("");
    expect(JSON.parse(text)).toMatchObject({
      ok: false,
      error: { code: "UNEXPECTED_FAILURE", source: "host" },
    });
    expect(text).not.toContain("kaboom");
    expect(text).not.toContain("/secret/path");
  });

  test("a throwing writer still cannot crash the run function", async () => {
    const h = harness({ engine: { boot: () => Promise.reject(new Error("x")) as never } });
    expect(await h.cli.run(["skills", "list"], signal)).toBe(1);
    expect(h.errs.join("")).toContain("✖ [INTERNAL] Erro inesperado na CLI.");
  });
});

describe("REQ-TEL-01 telemetry flush at the end of the execution", () => {
  test("runs once, after the output was written", async () => {
    const h = harness();
    await h.cli.run(["skills", "list"], signal);
    expect(h.timeline).toEqual(["stdout", "flush"]);
  });

  test("runs after a failed command too, and the exit code is unchanged", async () => {
    const failure = err(cliError.notFound("X", "Nada."));
    const h = harness({
      outcome: () => ({ kind: "output", source: "skills", result: failure, exitCode: 4 }),
    });
    expect(await h.cli.run(["skills", "fail"], signal)).toBe(4);
    expect(h.timeline.at(-1)).toBe("flush");
  });

  test("does not run when boot fails", async () => {
    const h = harness({
      engine: { boot: () => ({ isErr: () => true, error: cliError.internal("X", "x") }) as never },
    });
    await h.cli.run(["skills", "list"], signal);
    expect(h.timeline).not.toContain("flush");
  });

  test("a failed flush is silent without --verbose", async () => {
    const h = harness({
      flush: async () => ({ kind: "failed", warning: "Telemetria descartada." }),
    });
    expect(await h.cli.run(["skills", "list"], signal)).toBe(0);
    expect(h.errs).toEqual([]);
  });

  test("a failed flush is a warning on stderr with --verbose, stdout and exit code unchanged", async () => {
    const h = harness({
      flush: async () => ({ kind: "failed", warning: "Telemetria descartada." }),
    });
    expect(await h.cli.run(["skills", "list", "--verbose", "--json"], signal)).toBe(0);
    expect(h.errs.join("")).toBe("⚠ [TELEMETRY_UNAVAILABLE] Telemetria descartada.\n");
    expect(JSON.parse(h.out.join(""))).toMatchObject({ ok: true });
  });

  test("a flush that throws changes nothing", async () => {
    const h = harness({
      flush: async () => {
        throw new Error("boom");
      },
    });
    expect(await h.cli.run(["skills", "list"], signal)).toBe(0);
    expect(h.errs).toEqual([]);
  });

  test.each([
    [["skills", "list"], false],
    [["skills", "list", "--debug-telemetry"], true],
  ])("REQ-TEL-08 %j asks the engine to debug: %s", async (argv, debug) => {
    const seen: boolean[] = [];
    const h = harness({ onFlush: (flushOptions) => seen.push(flushOptions.debug) });
    await h.cli.run(argv, signal);
    expect(seen).toEqual([debug]);
  });
});

describe("REQ-DIAG-01 REQ-DIAG-02 host queries", () => {
  test("REQ-DIAG-01 a query is answered without booting or flushing telemetry", async () => {
    const h = harness({
      engine: {
        boot: () => {
          throw new Error("booted");
        },
      },
    });
    expect(await h.cli.run(["self", "doctor"], signal)).toBe(0);
    expect(h.out.join("")).toBe("✔ Sucesso: Saudável.\n");
    expect(h.queries).toEqual([{ kind: "doctor" }]);
    expect(h.timeline).toEqual(["query", "stdout"]);
  });

  test("REQ-DIAG-02 --json writes one envelope and an unknown path exits 4", async () => {
    const h = harness();
    expect(await h.cli.run(["--json", "self", "describe", "nope"], signal)).toBe(4);
    expect(JSON.parse(h.out.join(""))).toMatchObject({
      schemaVersion: 1,
      ok: false,
      error: { code: "COMMAND_NOT_FOUND", source: "host" },
    });
  });

  test("REQ-DIAG-02 a malformed query is a usage error without booting", async () => {
    const h = harness();
    expect(await h.cli.run(["self", "describe"], signal)).toBe(2);
    expect(h.queries).toEqual([]);
  });
});
