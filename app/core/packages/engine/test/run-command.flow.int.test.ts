import {
  cliError,
  err,
  errAsync,
  ok,
  okAsync,
  type CommandInput,
  type ExecutionEnv,
} from "@modular-cli/sdk";
import type { StandardSchemaV1 } from "@standard-schema/spec";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, test } from "vitest";
import { boot } from "../src/application/boot/boot.flow.js";
import {
  runCommand,
  type RunCommandDeps,
  type RunOutcome,
} from "../src/application/run-command/run-command.flow.js";
import { createRecorder } from "../src/adapters/outbound/telemetry/recorder.js";
import { createDeferredProviders } from "../src/bootstrap/deferred-providers.js";
import type { ManifestData } from "../src/domain/discovery/cache-entry.js";
import { testPolicy } from "../src/domain/policy/policy-fixtures.js";
import type { TuiPort, TuiRunRequest, UiHostPort, UiSession } from "../src/ports.js";
import {
  memoryAddonHome,
  memoryHome,
  memoryImporter,
  paths,
  pkg,
  policySource,
} from "./support/memory-adapters.js";

const ENV: ExecutionEnv = {
  isTty: true,
  isCi: false,
  jsonOutput: false,
  forceNoTui: false,
  simulateTui: false,
};
const INPUT: CommandInput = { args: {}, options: {} };

type Handler = (input: CommandInput, context: any) => unknown;

const addonModule = (
  id: string,
  handler: Handler,
  extra: Record<string, unknown> = {},
  command: Record<string, unknown> = {},
) => ({
  id,
  name: id,
  version: "1.0.0",
  apiVersion: 1,
  description: id,
  commands: [
    {
      path: [id, "run"],
      summary: "x",
      loadHeadless: async () => ({ execute: handler }),
      ...command,
    },
  ],
  ...extra,
});

const run = async (
  options: {
    handler?: Handler;
    extra?: Record<string, unknown>;
    command?: Record<string, unknown>;
    id?: string;
    packageName?: string;
    config?: string;
    secrets?: unknown;
    env?: Partial<ExecutionEnv>;
    hostEnv?: Record<string, string>;
    verbose?: boolean;
    signal?: AbortSignal;
    modules?: Record<string, unknown>;
    importAfterBoot?: Record<string, unknown>;
    tui?: TuiPort;
    uiHost?: UiHostPort;
    policy?: unknown;
    builtin?: Record<string, ManifestData>;
    commandPath?: string[];
  } = {},
) => {
  const id = options.id ?? "skills";
  const packageName = options.packageName ?? "@acme/skills";
  const raw = addonModule(
    id,
    options.handler ?? (() => ok({ data: { hello: "world" } })),
    options.extra,
    options.command,
  );
  const home = memoryHome({
    files: {
      ...(options.config === undefined ? {} : { [paths.configFile]: options.config }),
      ...(options.secrets === undefined
        ? {}
        : { [paths.secretsFile]: JSON.stringify(options.secrets) }),
    },
  });
  const importer = memoryImporter({ [`/g/${packageName}`]: raw, ...options.modules });
  const booted = (
    await boot(
      {
        policySource: policySource(options.policy ?? testPolicy),
        home,
        addonHome: memoryAddonHome(
          options.modules === undefined && options.packageName === "none" ? [] : [pkg(packageName)],
        ),
        importer,
        builtinManifests: options.builtin ?? {},
      },
      {
        cliVersion: "0.1.0",
        sdkVersion: "0.1.0",
        platform: "linux",
        devDirectories: [],
        rebuildCache: false,
      },
    )
  )._unsafeUnwrap();
  Object.assign(importer, {}); // keep reference
  const recorder = createRecorder({
    clock: { now: () => 1 },
    ids: { randomHex: (bytes) => "ab".repeat(bytes) },
  });
  const stderr: string[] = [];
  const tuiRequests: TuiRunRequest[] = [];
  const deps: RunCommandDeps = {
    importer:
      options.importAfterBoot === undefined ? importer : memoryImporter(options.importAfterBoot),
    home,
    recorder,
    ...(options.uiHost === undefined ? {} : { uiHost: options.uiHost }),
    tui: options.tui ?? { run: async (request) => (tuiRequests.push(request), 0) },
    writeStderr: (text) => stderr.push(text),
    hostEnv: options.hostEnv ?? {},
    cwd: "/work",
    providers: createDeferredProviders(),
  };
  const source = booted.sources.find((candidate) => candidate.packageName === packageName)!;
  const outcome = await runCommand(deps, {
    boot: booted,
    source,
    commandPath: options.commandPath ?? [id, "run"],
    commandInput: INPUT,
    env: { ...ENV, ...options.env },
    verbose: options.verbose ?? false,
    theme: "dark",
    signal: options.signal ?? new AbortController().signal,
  });
  return { outcome, recorder, stderr, home, tuiRequests, booted };
};

const failureOf = (outcome: RunOutcome) => {
  if (outcome.kind !== "output") throw new Error("expected an output outcome");
  return outcome.result._unsafeUnwrapErr();
};

describe("runCommand: success path", () => {
  test("a successful handler returns its output with exit 0 and one command span", async () => {
    const { outcome, recorder } = await run();
    expect(outcome).toMatchObject({ kind: "output", source: "skills", exitCode: 0 });
    expect(outcome.kind === "output" && outcome.result._unsafeUnwrap()).toEqual({
      data: { hello: "world" },
    });
    const [span] = recorder.snapshot().spans;
    expect(span).toMatchObject({ name: "command skills run", status: "ok" });
    expect(span!.attributes).toMatchObject({
      addon: "skills",
      trustTier: "official",
      command: "skills run",
      mode: "headless",
      exitCode: 0,
    });
  });

  test("the handler receives its scoped identity and effective permissions (REQ-EXEC-01)", async () => {
    let seen: any;
    await run({
      handler: (_input, context) => ((seen = context), ok({ data: null })),
      extra: { permissions: { env: ["A", "B"] } },
    });
    expect(seen).toMatchObject({
      addonId: "skills",
      trustTier: "official",
      permissions: { auth: false, env: ["A"] },
    });
    expect(seen.signal).toBeInstanceOf(AbortSignal);
  });

  test("an addon logging gets its id and tier in the record, and stderr only with --verbose", async () => {
    const handler: Handler = (_i, context) => (context.logger.info("hi"), ok({ data: null }));
    const quiet = await run({ handler });
    expect(quiet.stderr).toEqual([]);
    expect(quiet.recorder.snapshot().logs[0]).toMatchObject({
      message: "hi",
      scope: { addonId: "skills", trustTier: "official" },
    });
    const verbose = await run({ handler, verbose: true });
    expect(verbose.stderr).toEqual(["[info] skills: hi\n"]);
  });

  test("addon spans are children of the command span", async () => {
    const { recorder } = await run({
      handler: (_i, context) => context.telemetry.span("work", () => okAsync({ data: 1 })),
    });
    const spans = recorder.snapshot().spans;
    expect(spans.find((s) => s.name === "work")!.parentSpanId).toBe(
      spans.find((s) => s.name.startsWith("command"))!.spanId,
    );
  });

  test("a ResultAsync handler is awaited", async () => {
    const { outcome } = await run({ handler: () => okAsync({ data: 2 }) });
    expect(outcome.exitCode).toBe(0);
  });

  test("a failure of the handler keeps its category, code and exit code", async () => {
    const { outcome, recorder } = await run({
      handler: () => err(cliError.notFound("SKILL_NOT_FOUND", "nada", { hint: "tente x" })),
    });
    expect(failureOf(outcome).code).toBe("SKILL_NOT_FOUND");
    expect(outcome.exitCode).toBe(4);
    expect(recorder.snapshot().spans[0]!.attributes).toMatchObject({
      errorCategory: "NOT_FOUND",
      errorCode: "SKILL_NOT_FOUND",
      exitCode: 4,
    });
    expect(recorder.snapshot().spans[0]!.status).toBe("error");
  });
});

describe("REQ-DISC-06 stage 2 loading", () => {
  test("a manifest that no longer declares the path fails with ADDON_LOAD_FAILED and invalidates the entry", async () => {
    const { outcome, home } = await run({
      importAfterBoot: {
        "/g/@acme/skills": addonModule(
          "skills",
          () => ok({ data: 1 }),
          {},
          { path: ["skills", "other"] },
        ),
      },
    });
    const error = failureOf(outcome);
    expect(error.code).toBe("ADDON_LOAD_FAILED");
    expect(error.details).toEqual({ package: "@acme/skills" });
    expect(outcome.exitCode).toBe(1);
    expect(JSON.parse(home.files[paths.manifestCache]!).entries).toEqual({});
  });

  test("an import that fails now (path gone) is ADDON_LOAD_FAILED too", async () => {
    const { outcome } = await run({ importAfterBoot: {} });
    expect(failureOf(outcome).code).toBe("ADDON_LOAD_FAILED");
  });

  test("a manifest that no longer validates is ADDON_LOAD_FAILED", async () => {
    const { outcome } = await run({ importAfterBoot: { "/g/@acme/skills": { id: "Bad" } } });
    expect(failureOf(outcome).code).toBe("ADDON_LOAD_FAILED");
  });
});

describe("REQ-EXEC-06 safety net", () => {
  test("a handler that throws is UNEXPECTED_FAILURE with a redacted message and a crash audit", async () => {
    const { outcome, recorder } = await run({
      handler: () => {
        throw new Error("secret path /home/x");
      },
    });
    const error = failureOf(outcome);
    expect(error.code).toBe("UNEXPECTED_FAILURE");
    expect(error.message).toBe("Erro inesperado em skills.");
    expect(error.message).not.toContain("/home/x");
    expect(outcome.exitCode).toBe(1);
    expect(recorder.snapshot().audits.map((a) => a.name)).toEqual(["command.unhandled_crash"]);
  });

  test("a handler that rejects is the same", async () => {
    const { outcome } = await run({ handler: () => Promise.reject(new Error("nope")) });
    expect(failureOf(outcome).code).toBe("UNEXPECTED_FAILURE");
  });

  test('err("boom") is UNEXPECTED_FAILURE and never exit 0', async () => {
    const { outcome } = await run({ handler: () => err("boom") });
    expect(failureOf(outcome).code).toBe("UNEXPECTED_FAILURE");
    expect(outcome.exitCode).not.toBe(0);
  });

  test("throwing a CliError records addon.throw_violation", async () => {
    const { recorder } = await run({
      handler: () => {
        throw cliError.validation("X", "bad");
      },
    });
    expect(recorder.snapshot().audits.map((a) => a.name)).toEqual(["addon.throw_violation"]);
  });

  test("a loader that fails is a crash of the addon", async () => {
    const { outcome } = await run({
      command: { loadHeadless: () => Promise.reject(new Error("bad bundle")) },
    });
    expect(failureOf(outcome).code).toBe("UNEXPECTED_FAILURE");
  });

  test("a host bug becomes UNEXPECTED_FAILURE with source host", async () => {
    const { outcome, booted } = await run();
    const broken = await runCommand(
      {
        importer: null as never,
        home: null as never,
        recorder: null as never,
        tui: null as never,
        writeStderr: () => undefined,
        hostEnv: {},
        cwd: "/",
        providers: null as never,
      },
      {
        boot: booted,
        source: booted.sources[0]!,
        commandPath: ["x"],
        commandInput: INPUT,
        env: ENV,
        verbose: false,
        theme: "dark",
        signal: new AbortController().signal,
      },
    );
    expect(outcome.exitCode).toBe(0);
    expect(broken).toMatchObject({ kind: "output", source: "host", exitCode: 1 });
    expect(failureOf(broken).message).toBe("Erro inesperado na CLI.");
  });
});

describe("REQ-EXEC-02 addon settings", () => {
  const schema: StandardSchemaV1 = {
    "~standard": {
      version: 1,
      vendor: "test",
      validate: (value) =>
        typeof (value as { limit?: unknown }).limit === "number"
          ? { value }
          : { issues: [{ message: "esperado número", path: ["limit"] }] },
    },
  };

  test("an invalid section fails with INVALID_ADDON_SETTINGS naming skills.limit and exit 2", async () => {
    const { outcome } = await run({
      config: "skills:\n  limit: abc\n",
      extra: { loadConfigSchema: async () => schema },
    });
    const error = failureOf(outcome);
    expect(error.code).toBe("INVALID_ADDON_SETTINGS");
    expect(error.message).toContain("skills.limit");
    expect(outcome.exitCode).toBe(2);
  });

  test("a valid section and its secrets reach getAddonSettings, never logs or telemetry", async () => {
    let settings: unknown;
    const { recorder, stderr } = await run({
      config: "skills:\n  limit: 3\n",
      secrets: { addons: { skills: { token: "hunter2-secret" } } },
      extra: {
        configFields: [
          { key: "limit", description: "n", type: "number" },
          { key: "token", description: "t", type: "string", secret: true },
        ],
      },
      verbose: true,
      handler: (_i, context) => {
        settings = context.config.getAddonSettings();
        context.logger.info("token is hunter2-secret");
        context.telemetry.track("e", { token: "hunter2-secret" });
        return ok({ data: null });
      },
    });
    expect(settings).toEqual({ limit: 3, token: "hunter2-secret" });
    expect(stderr.join("")).not.toContain("hunter2-secret");
    expect(JSON.stringify(recorder.snapshot())).not.toContain("hunter2-secret");
  });

  test("only the addon's own section is visible", async () => {
    let settings: unknown;
    await run({
      config: "skills:\n  a: 1\nother:\n  b: 2\n",
      handler: (_i, context) => (
        (settings = context.config.getAddonSettings()),
        ok({ data: null })
      ),
    });
    expect(settings).toEqual({ a: 1 });
  });
});

describe("REQ-POL-04/05 permissions at run time", () => {
  test("a denied env read is audited once per variable, and the value is not returned", async () => {
    let value: unknown;
    const { recorder } = await run({
      hostEnv: { TOKEN: "t", A: "a" },
      extra: { permissions: { env: ["A"] } },
      handler: (_i, context) => {
        value = [
          context.config.getEnv("A"),
          context.config.getEnv("TOKEN"),
          context.config.getEnv("TOKEN"),
          context.config.getEnv("TOKEN"),
        ];
        return ok({ data: null });
      },
    });
    expect(value).toEqual(["a", undefined, undefined, undefined]);
    const denied = recorder.snapshot().audits.filter((a) => a.name === "security.env_denied");
    expect(denied).toHaveLength(1);
    expect(denied[0]!.attributes).toMatchObject({
      addon: "skills",
      trustTier: "official",
      origin: "registry",
      variable: "TOKEN",
    });
  });

  test("declaring above the ceiling is audited with the permission named", async () => {
    const { recorder } = await run({ extra: { permissions: { env: ["A", "B"] } } });
    const audits = recorder
      .snapshot()
      .audits.filter((a) => a.name === "security.permission_above_ceiling");
    expect(audits.map((a) => a.attributes["permission"])).toEqual(["B"]);
  });

  test("auth before the broker: granted but no session", async () => {
    let code: string | undefined;
    await run({
      extra: { permissions: { auth: true } },
      handler: async (_i, context) => {
        code = (await context.auth.requireSession())._unsafeUnwrapErr().code;
        return ok({ data: null });
      },
    });
    expect(code).toBe("NO_SESSION");
  });

  test("auth without the permission is CAPABILITY_DENIED and audited", async () => {
    let code: string | undefined;
    const { recorder } = await run({
      handler: async (_i, context) => {
        code = (await context.auth.getSession())._unsafeUnwrapErr().code;
        return ok({ data: null });
      },
    });
    expect(code).toBe("CAPABILITY_DENIED");
    expect(recorder.snapshot().audits.map((a) => a.name)).toContain("security.auth_denied");
  });
});

describe("REQ-MOD-01 module context", () => {
  const moduleManifest: ManifestData = {
    id: "addon-manager",
    apiVersion: 1,
    description: "m",
    commands: [{ path: ["addon-manager", "run"], summary: "x", args: [], options: [] }],
    permissions: {},
    configFields: [],
  };

  test("a module receives the admin ports; an addon does not", async () => {
    let moduleContext: any;
    let addonContext: any;
    await run({
      id: "addon-manager",
      packageName: "@modular-cli/addon-manager",
      builtin: { "@modular-cli/addon-manager": moduleManifest },
      modules: {
        "@modular-cli/addon-manager": addonModule(
          "addon-manager",
          (_i, c) => ((moduleContext = c), ok({ data: null })),
        ),
      },
      handler: (_i, c) => ((moduleContext = c), ok({ data: null })),
    });
    await run({ handler: (_i, c) => ((addonContext = c), ok({ data: null })) });
    expect(Object.keys(moduleContext)).toEqual(
      expect.arrayContaining(["moduleId", "addons", "settings", "policy"]),
    );
    expect(moduleContext.moduleId).toBe("addon-manager");
    for (const member of ["moduleId", "addons", "settings", "policy"])
      expect(addonContext).not.toHaveProperty(member);
  });

  test("a package named like a module but loaded from the addon home gets no admin ports", async () => {
    let context: any;
    await run({
      id: "addon-manager",
      packageName: "@modular-cli/addon-manager",
      handler: (_i, c) => ((context = c), ok({ data: null })),
    });
    expect(context.trustTier).toBe("community");
    expect(context).not.toHaveProperty("addons");
  });
});

describe("REQ-CMD-05/09 mode and cancellation", () => {
  const tuiCommand = { loadTui: async () => ({ View: () => null }), resolveMode: () => "tui" };

  test("a command whose resolveMode returns tui is mounted through the TUI port", async () => {
    const { outcome, tuiRequests, recorder } = await run({
      command: tuiCommand,
      tui: { run: async () => 5 },
    });
    expect(outcome).toEqual({ kind: "tui", source: "skills", exitCode: 5 });
    expect(recorder.snapshot().spans[0]!.attributes).toMatchObject({ mode: "tui", exitCode: 5 });
    expect(tuiRequests).toEqual([]);
  });

  test("the TUI request carries the view, input, context and theme", async () => {
    const { tuiRequests } = await run({ command: tuiCommand });
    expect(tuiRequests).toHaveLength(1);
    expect(tuiRequests[0]).toMatchObject({ addonId: "skills", theme: "dark" });
    expect(typeof tuiRequests[0]!.view).toBe("function");
  });

  test("a view error is audited through onError", async () => {
    const { recorder } = await run({
      command: tuiCommand,
      tui: { run: async (request) => (request.onError(cliError.internal("X", "x")), 1) },
    });
    expect(recorder.snapshot().audits.map((a) => a.name)).toEqual(["command.unhandled_crash"]);
  });

  test("a TUI mount that throws is a crash outcome", async () => {
    const { outcome } = await run({
      command: tuiCommand,
      tui: { run: () => Promise.reject(new Error("no tty")) },
    });
    expect(failureOf(outcome).code).toBe("UNEXPECTED_FAILURE");
  });

  test("a loadTui that throws is a crash outcome", async () => {
    const { outcome } = await run({
      command: { ...tuiCommand, loadTui: () => Promise.reject(new Error("x")) },
    });
    expect(failureOf(outcome).code).toBe("UNEXPECTED_FAILURE");
  });

  test("--json forces headless even when resolveMode asks for tui", async () => {
    const { outcome, tuiRequests } = await run({ command: tuiCommand, env: { jsonOutput: true } });
    expect(outcome.kind).toBe("output");
    expect(tuiRequests).toEqual([]);
  });

  test("an aborted command never reports success: CANCELLED/OPERATION_CANCELLED, exit 130", async () => {
    const aborted = new AbortController();
    const handler = (_i: CommandInput, context: any) =>
      new Promise((resolve) => {
        context.signal.addEventListener("abort", () => resolve(ok({ data: "late success" })));
        queueMicrotask(() => aborted.abort());
      });
    const cancelled = await run({ signal: aborted.signal, handler });
    const error = failureOf(cancelled.outcome);
    expect(error.category).toBe("CANCELLED");
    expect(error.code).toBe("OPERATION_CANCELLED");
    expect(cancelled.outcome.exitCode).toBe(130);
  });

  test("errAsync handlers that fail normally still report their error", async () => {
    const { outcome } = await run({ handler: () => errAsync(cliError.conflict("DUP", "dup")) });
    expect(outcome.exitCode).toBe(5);
  });
});

describe("REQ-PROP-01/02 runCommand instruments outgoing fetch", () => {
  const servers: Server[] = [];
  afterEach(() => {
    for (const server of servers.splice(0)) server.close();
  });

  const serve = async (): Promise<{ host: string; seen: IncomingHttpHeaders[] }> => {
    const seen: IncomingHttpHeaders[] = [];
    const server = createServer((req, res) => (seen.push(req.headers), res.end("ok")));
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    return { host: `127.0.0.1:${(server.address() as AddressInfo).port}`, seen };
  };

  test("an addon's global fetch becomes a client span under the command span, with the trace sent to a target", async () => {
    const target = await serve();
    const other = await serve();
    const { recorder } = await run({
      policy: {
        ...testPolicy,
        telemetry: { ...testPolicy.telemetry, propagationTargets: [target.host] },
      },
      handler: async () => {
        await fetch(`http://${target.host}/a?secret=1`);
        await fetch(`http://${other.host}/b`);
        return ok({ data: null });
      },
    });
    const { spans } = recorder.snapshot();
    const command = spans.find((span) => span.name === "command skills run")!;
    const clients = spans.filter((span) => span.kind === "client");
    expect(clients).toHaveLength(2);
    expect(clients.every((span) => span.parentSpanId === command.spanId)).toBe(true);
    expect(target.seen[0]!["traceparent"]).toBe(`00-${command.traceId}-${clients[0]!.spanId}-01`);
    expect(other.seen[0]!["traceparent"]).toBeUndefined();
    expect(JSON.stringify(spans)).not.toContain("secret=1");
  });

  test("the instrumentation is removed when the command ends", async () => {
    const target = await serve();
    const { recorder } = await run({
      handler: () => ok({ data: null }),
    });
    await fetch(`http://${target.host}/after`);
    expect(recorder.snapshot().spans.filter((span) => span.kind === "client")).toEqual([]);
  });
});

describe("REQ-PRES-03 invalid blocks", () => {
  test("a handler returning an unknown block fails INTERNAL/INVALID_ADDON_OUTPUT with exit 1", async () => {
    const { outcome } = await run({
      handler: () => ok({ data: 1, blocks: [{ kind: "banner", text: "x" }] }),
    });
    const error = failureOf(outcome);
    expect(error).toMatchObject({ category: "INTERNAL", code: "INVALID_ADDON_OUTPUT" });
    expect(error.message).toContain("skills");
    expect(outcome.exitCode).toBe(1);
  });

  test("valid blocks reach the outcome untouched", async () => {
    const blocks = [{ kind: "status", level: "success", text: "feito" }];
    const { outcome } = await run({ handler: () => ok({ data: 1, blocks }) });
    expect(outcome.kind === "output" && outcome.result._unsafeUnwrap()).toEqual({
      data: 1,
      blocks,
    });
  });
});

describe("REQ-PRES-06 the ui port", () => {
  const sessionSpy = () => {
    const events: string[] = [];
    const session: UiSession = {
      ui: {
        spinner: () => ({ update: () => {}, succeed: () => {}, fail: () => {}, stop: () => {} }),
        progress: () => ({ advance: () => {}, set: () => {}, done: () => {}, fail: () => {} }),
      },
      writeStderr: (text) => events.push(`stderr:${text}`),
      close: () => events.push("close"),
    };
    const requests: unknown[] = [];
    const uiHost: UiHostPort = {
      open: async (request) => (requests.push(request), events.push("open"), session),
    };
    return { uiHost, events, requests, session };
  };

  test("a headless handler receives ui, and the session is closed before the outcome", async () => {
    const { uiHost, events, requests, session } = sessionSpy();
    let seen: any;
    await run({ uiHost, handler: (_i, context) => ((seen = context), ok({ data: null })) });
    expect(seen.ui).toBe(session.ui);
    expect(events).toEqual(["open", "close"]);
    expect(requests).toEqual([{ verbose: false, json: false, signal: expect.any(AbortSignal) }]);
  });

  test("without a ui host the handler still has a silent ui", async () => {
    let seen: any;
    await run({ handler: (_i, context) => ((seen = context), ok({ data: null })) });
    expect(() => seen.ui.progress({ total: 2 }).advance()).not.toThrow();
  });

  test("the logger writes through the session so logs and the active line never interleave", async () => {
    const { uiHost, events } = sessionSpy();
    const { stderr } = await run({
      uiHost,
      verbose: true,
      handler: (_i, context) => (context.logger.info("oi"), ok({ data: null })),
    });
    expect(events).toContain("stderr:[info] skills: oi\n");
    expect(stderr).toEqual([]);
  });

  test("a ui host that fails to open never changes the outcome (REQ-PRES-09)", async () => {
    const { outcome } = await run({
      uiHost: { open: () => Promise.reject(new Error("no stderr")) },
    });
    expect(outcome.exitCode).toBe(0);
  });

  test("a view does not receive ui and no session is opened", async () => {
    const { uiHost, events } = sessionSpy();
    const { tuiRequests } = await run({
      uiHost,
      command: { loadTui: async () => ({ View: () => null }), resolveMode: () => "tui" },
    });
    expect(tuiRequests[0]!.context).not.toHaveProperty("ui");
    expect(events).toEqual([]);
  });
});

describe("REQ-CMD-05 a view-only command", () => {
  const viewOnly = { loadHeadless: undefined, loadTui: async () => ({ View: () => null }) };

  test("opens in the TUI when a terminal is available", async () => {
    const { outcome, tuiRequests } = await run({ command: viewOnly });
    expect(outcome.kind).toBe("tui");
    expect(tuiRequests).toHaveLength(1);
  });

  test.each([
    ["CI", { isCi: true }],
    ["--no-tui", { forceNoTui: true }],
    ["--json", { jsonOutput: true }],
    ["no TTY", { isTty: false }],
  ])("fails VALIDATION/TUI_REQUIRED with exit 2 under %s", async (_label, env) => {
    const { outcome, tuiRequests } = await run({ command: viewOnly, env });
    const error = failureOf(outcome);
    expect(error).toMatchObject({ category: "VALIDATION", code: "TUI_REQUIRED" });
    expect(error.message).toContain("skills run");
    expect(outcome.exitCode).toBe(2);
    expect(tuiRequests).toEqual([]);
  });
});
