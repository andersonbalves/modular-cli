import { ok, okAsync } from "neverthrow";
import { describe, expect, test, vi } from "vitest";
import { cliError } from "../domain/errors/cli-error.js";
import { err } from "../domain/fp/index.js";
import type { CommandDefinition, HeadlessModule } from "../domain/manifest/command-definition.js";
import type { AddonManifest } from "../domain/manifest/manifest.js";
import {
  verifyAddon,
  type AddonCheckId,
  type AddonFixture,
  type AddonReport,
} from "./verify-addon.js";

const headless = (execute: HeadlessModule["execute"]) => async (): Promise<HeadlessModule> => ({
  execute,
});

const greet: HeadlessModule["execute"] = (input) =>
  input.args["name"] === " "
    ? err(cliError.validation("INVALID_NAME", "Nome inválido."))
    : ok({ data: { greeting: `Olá, ${String(input.args["name"])}!` } });

const command = (overrides: Partial<CommandDefinition> = {}): CommandDefinition => ({
  path: ["demo", "say"],
  summary: "Cumprimenta",
  loadHeadless: headless(greet),
  ...overrides,
});

const manifest = (overrides: Partial<AddonManifest> = {}): AddonManifest => ({
  id: "demo",
  name: "Demo",
  version: "1.0.0",
  apiVersion: 1,
  description: "Addon de teste.",
  commands: [command()],
  ...overrides,
});

const fixtures: readonly AddonFixture[] = [
  {
    command: ["demo", "say"],
    input: { args: { name: "Ana" }, options: {} },
    expect: { ok: true, data: { greeting: "Olá, Ana!" } },
  },
  {
    command: ["demo", "say"],
    input: { args: { name: " " }, options: {} },
    expect: { ok: false, category: "VALIDATION", code: "INVALID_NAME" },
  },
];

const statusOf = (report: AddonReport, id: AddonCheckId) =>
  report.checks.find((check) => check.id === id)?.status;
const codesOf = (report: AddonReport, id: AddonCheckId) =>
  report.checks.find((check) => check.id === id)?.findings.map((finding) => finding.code);

describe("REQ-TKIT-08 verifyAddon: valid addon", () => {
  test("REQ-TKIT-08 every check passes or does not apply, without a TTY or credentials", async () => {
    const report = await verifyAddon({ manifest: manifest(), fixtures });
    expect(report.passed).toBe(true);
    expect(report.checks.map((check) => [check.id, check.status])).toEqual([
      ["manifest", "passed"],
      ["api-version", "passed"],
      ["lazy-loading", "passed"],
      ["headless", "passed"],
      ["blocks", "passed"],
      ["terminal-writes", "passed"],
      ["serialization", "passed"],
      ["errors", "passed"],
      ["cancellation", "not-applicable"],
      ["views", "not-applicable"],
    ]);
  });
});

describe("REQ-TKIT-08 verifyAddon: invalid package", () => {
  test("REQ-TKIT-08 an invalid manifest keeps the SDK code and invokes no handler", async () => {
    const load = vi.fn(headless(greet));
    const report = await verifyAddon({
      manifest: manifest({ name: "", commands: [command({ loadHeadless: load })] }),
      fixtures,
    });
    expect(report.passed).toBe(false);
    expect(codesOf(report, "manifest")).toEqual(["INVALID_MANIFEST"]);
    expect(statusOf(report, "headless")).toBe("missing");
    expect(load).not.toHaveBeenCalled();
  });

  test("REQ-TKIT-08 an API the SDK does not know is UNSUPPORTED_API_VERSION", async () => {
    const load = vi.fn(headless(greet));
    const report = await verifyAddon({
      manifest: { ...manifest({ commands: [command({ loadHeadless: load })] }), apiVersion: 2 },
      fixtures,
    });
    expect(codesOf(report, "api-version")).toEqual(["UNSUPPORTED_API_VERSION"]);
    expect(load).not.toHaveBeenCalled();
  });

  test("REQ-TKIT-08 an API outside the host's supported versions fails and runs nothing", async () => {
    const load = vi.fn(headless(greet));
    const report = await verifyAddon({
      manifest: manifest({ commands: [command({ loadHeadless: load })] }),
      fixtures,
      supportedApiVersions: [2],
    });
    expect(statusOf(report, "api-version")).toBe("failed");
    expect(load).not.toHaveBeenCalled();
  });
});

describe("REQ-TKIT-08 verifyAddon: misbehaving loader", () => {
  test("REQ-TKIT-08 a view loaded on the headless path fails lazy loading", async () => {
    const view = { View: () => null };
    const eager: CommandDefinition = command({
      loadTui: async () => view,
      loadHeadless: async () => {
        await eager.loadTui?.();
        return { execute: greet };
      },
    });
    const report = await verifyAddon({
      manifest: manifest({ commands: [eager] }),
      fixtures: [...fixtures, { command: ["demo", "say"], renderView: () => undefined }],
    });
    expect(statusOf(report, "lazy-loading")).toBe("failed");
    expect(codesOf(report, "lazy-loading")).toContain("VIEW_LOADED_WITHOUT_TUI");
  });

  test("REQ-TKIT-08 a loader that returns a materialized value is eager", async () => {
    const report = await verifyAddon({
      manifest: manifest({
        commands: [command({ loadHeadless: (() => ({ execute: greet })) as never })],
      }),
      fixtures,
    });
    expect(codesOf(report, "lazy-loading")).toContain("LOADER_NOT_DEFERRED");
  });

  test("REQ-TKIT-08 the manifest's loaders are restored after verification", async () => {
    const original = command();
    const load = original.loadHeadless;
    await verifyAddon({ manifest: manifest({ commands: [original] }), fixtures });
    expect(original.loadHeadless).toBe(load);
  });

  test.each([
    ["a BigInt", 1n],
    ["NaN", Number.NaN],
    ["a Date", new Date(0)],
    ["undefined inside", { a: undefined }],
    ["a Map", new Map([["a", 1]])],
  ])("REQ-TKIT-08 data with %s fails serialization", async (_label, data) => {
    const report = await verifyAddon({
      manifest: manifest({
        commands: [command({ loadHeadless: headless(() => ok({ data: data as never })) })],
      }),
      fixtures: [{ command: ["demo", "say"], expect: { ok: true } }],
    });
    expect(codesOf(report, "serialization")).toEqual(["DATA_NOT_SERIALIZABLE"]);
  });

  test("REQ-TKIT-08 a throwing handler fails headless with a safe identifier and no cause", async () => {
    const report = await verifyAddon({
      manifest: manifest({
        commands: [
          command({
            loadHeadless: headless(() => {
              throw new Error("token=secret-canary");
            }),
          }),
        ],
      }),
      fixtures,
    });
    expect(codesOf(report, "headless")).toContain("UNEXPECTED_FAILURE");
    expect(JSON.stringify(report)).not.toContain("secret-canary");
  });

  test("REQ-TKIT-08 an outcome that differs from the fixture fails", async () => {
    const report = await verifyAddon({
      manifest: manifest(),
      fixtures: [
        {
          command: ["demo", "say"],
          input: { args: { name: "Bia" }, options: {} },
          expect: { ok: true, data: {} },
        },
        fixtures[1] as AddonFixture,
      ],
    });
    expect(codesOf(report, "headless")).toEqual(["OUTCOME_MISMATCH"]);
  });

  test("REQ-TKIT-08 a resolveMode that throws fails headless", async () => {
    const report = await verifyAddon({
      manifest: manifest({
        commands: [
          command({
            resolveMode: () => {
              throw new Error("boom");
            },
            loadTui: async () => ({ View: () => null }),
          }),
        ],
      }),
      fixtures: [...fixtures, { command: ["demo", "say"], renderView: () => undefined }],
    });
    expect(codesOf(report, "headless")).toContain("MODE_RESOLUTION_FAILED");
  });
});

describe("REQ-TKIT-08 verifyAddon: cancellation", () => {
  const withAuth = (execute: HeadlessModule["execute"]) =>
    manifest({
      permissions: { auth: true },
      commands: [command({ loadHeadless: headless(execute) })],
    });
  const cancelled: AddonFixture = { command: ["demo", "say"], cancel: true };
  const propagates: HeadlessModule["execute"] = (input, context) =>
    input.args["name"] === " "
      ? err(cliError.validation("INVALID_NAME", "Nome inválido."))
      : input.args["name"] === "Ana"
        ? ok({ data: { greeting: "Olá, Ana!" } })
        : context.auth.fetch("https://api.example.com").map(() => ({ data: null }));

  test("REQ-TKIT-08 a handler that propagates the cancellation passes", async () => {
    const report = await verifyAddon({
      manifest: withAuth(propagates),
      fixtures: [...fixtures, cancelled],
    });
    expect(statusOf(report, "cancellation")).toBe("passed");
    expect(report.passed).toBe(true);
  });

  test("REQ-TKIT-08 the handler sees an aborted signal, as under the host", async () => {
    let aborted: boolean | undefined;
    await verifyAddon({
      manifest: withAuth((_input, context) => {
        aborted = (context as typeof context & { signal: AbortSignal }).signal.aborted;
        return err(cliError.cancelled());
      }),
      fixtures: [cancelled],
    });
    expect(aborted).toBe(true);
  });

  test("REQ-TKIT-08 a handler that swallows the cancellation fails", async () => {
    const report = await verifyAddon({
      manifest: withAuth((input, context) =>
        input.args["name"] === undefined
          ? context.auth
              .fetch("https://api.example.com")
              .map(() => ({ data: null }))
              .orElse(() => okAsync({ data: null }))
          : propagates(input, context),
      ),
      fixtures: [...fixtures, cancelled],
    });
    expect(codesOf(report, "cancellation")).toEqual(["CANCELLATION_IGNORED"]);
  });

  test("REQ-TKIT-08 a handler that never settles fails instead of hanging", async () => {
    const report = await verifyAddon({
      manifest: withAuth(() => new Promise(() => undefined) as never),
      fixtures: [cancelled],
      timeoutMs: 20,
    });
    expect(codesOf(report, "cancellation")).toEqual(["TIMED_OUT"]);
  });

  test("REQ-TKIT-08 an addon using the session without a cancel fixture is missing evidence", async () => {
    const report = await verifyAddon({ manifest: withAuth(propagates), fixtures });
    expect(statusOf(report, "cancellation")).toBe("missing");
    expect(report.passed).toBe(false);
  });
});

describe("REQ-TKIT-08 verifyAddon: declared views and missing evidence", () => {
  const View = () => null;
  const withView = manifest({ commands: [command({ loadTui: async () => ({ View }) })] });

  test("REQ-TKIT-08 the view is handed to the fixture's disposable renderer", async () => {
    const renderView = vi.fn();
    const report = await verifyAddon({
      manifest: withView,
      fixtures: [...fixtures, { command: "demo say", renderView }],
    });
    expect(statusOf(report, "views")).toBe("passed");
    expect(renderView).toHaveBeenCalledWith(
      View,
      expect.objectContaining({ onExit: expect.any(Function) }),
    );
  });

  test("REQ-TKIT-08 a declared view without a renderer is missing evidence", async () => {
    const report = await verifyAddon({ manifest: withView, fixtures });
    expect(statusOf(report, "views")).toBe("missing");
    expect(report.passed).toBe(false);
  });

  test("REQ-TKIT-08 a renderer that throws fails the view check", async () => {
    const report = await verifyAddon({
      manifest: withView,
      fixtures: [
        ...fixtures,
        {
          command: "demo say",
          renderView: () => {
            throw new Error("boom");
          },
        },
      ],
    });
    expect(codesOf(report, "views")).toEqual(["VIEW_FAILED"]);
  });

  test("REQ-TKIT-08 no fixtures at all cannot pass", async () => {
    const report = await verifyAddon({ manifest: manifest(), fixtures: [] });
    expect(statusOf(report, "headless")).toBe("missing");
    expect(statusOf(report, "serialization")).toBe("missing");
    expect(statusOf(report, "errors")).toBe("missing");
    expect(report.passed).toBe(false);
  });

  test("REQ-TKIT-08 a fixture naming an undeclared command fails", async () => {
    const report = await verifyAddon({
      manifest: manifest(),
      fixtures: [...fixtures, { command: "demo nope", expect: { ok: true } }],
    });
    expect(codesOf(report, "headless")).toEqual(["UNKNOWN_COMMAND"]);
  });
});

describe("REQ-TKIT-08 verifyAddon: presentation", () => {
  const withHandler = (execute: HeadlessModule["execute"]): AddonManifest =>
    manifest({ commands: [command({ loadHeadless: headless(execute) })] });
  const run = (execute: HeadlessModule["execute"]) =>
    verifyAddon({
      manifest: withHandler(execute),
      fixtures: [{ command: ["demo", "say"], expect: { ok: true } }],
    });

  test("valid blocks pass the blocks check", async () => {
    const report = await run(() =>
      ok({ data: 1, blocks: [{ kind: "status", level: "success", text: "feito" }] }),
    );
    expect(statusOf(report, "blocks")).toBe("passed");
    expect(statusOf(report, "terminal-writes")).toBe("passed");
  });

  test("REQ-TKIT-08 a block outside the vocabulary fails, naming the first issue, and the run goes on", async () => {
    const report = await run(() => ok({ data: 1, blocks: [{ kind: "chart" } as never] }));
    expect(statusOf(report, "blocks")).toBe("failed");
    const [finding] = report.checks.find((check) => check.id === "blocks")?.findings ?? [];
    expect(finding).toEqual({
      code: "INVALID_BLOCKS",
      command: "demo say",
      message: 'blocks[0].kind: "chart" não está no vocabulário',
    });
    expect(statusOf(report, "headless")).toBe("passed");
    expect(statusOf(report, "serialization")).toBe("passed");
  });

  test("REQ-TKIT-08 a handler that writes to process.stdout fails the terminal check without aborting", async () => {
    const calls: string[] = [];
    const report = await verifyAddon({
      manifest: manifest({
        commands: [
          command({
            loadHeadless: headless(() => {
              process.stdout.write("direto\n");
              return ok({ data: 1 });
            }),
          }),
        ],
      }),
      fixtures: [
        { command: ["demo", "say"], expect: { ok: true } },
        { command: ["demo", "say"], expect: { ok: true, data: 1 } },
      ],
    });
    calls.push(statusOf(report, "terminal-writes") ?? "");
    expect(calls).toEqual(["failed"]);
    expect(codesOf(report, "terminal-writes")).toEqual(["TERMINAL_WRITE", "TERMINAL_WRITE"]);
    expect(statusOf(report, "headless")).toBe("passed");
    expect(report.passed).toBe(false);
  });

  test("REQ-TKIT-08 console.log in a handler fails the same check", async () => {
    const report = await run(() => {
      console.log("direto");
      return ok({ data: 1 });
    });
    expect(codesOf(report, "terminal-writes")).toEqual(["TERMINAL_WRITE"]);
  });

  test("a handler that only uses ui and blocks passes the terminal check", async () => {
    const report = await run((_input, context) => {
      const progress = context.ui.progress({ total: 2 });
      progress.advance();
      progress.done();
      return ok({ data: 1 });
    });
    expect(statusOf(report, "terminal-writes")).toBe("passed");
  });

  test("a view-only command needs no headless fixture", async () => {
    const report = await verifyAddon({
      manifest: manifest({
        commands: [
          {
            path: ["demo", "browse"],
            summary: "Navega",
            loadTui: async () => ({ View: () => null }),
          },
        ],
      }),
      fixtures: [{ command: ["demo", "browse"], renderView: () => undefined }],
    });
    expect(statusOf(report, "headless")).toBe("not-applicable");
    expect(statusOf(report, "terminal-writes")).toBe("not-applicable");
    expect(statusOf(report, "views")).toBe("passed");
    expect(report.passed).toBe(true);
  });
});
