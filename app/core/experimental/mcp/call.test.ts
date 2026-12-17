import { cliError, err, ok } from "@modular-cli/sdk";
import { describe, expect, test, vi } from "vitest";
import { callTool, listTools, type McpDeps } from "./call.ts";
import { catalog, entry } from "./catalog-fixtures.ts";

const granted = JSON.stringify({ version: 1, tools: ["self_commands", "self_describe"] });

const deps = (over: Partial<McpDeps> = {}) => {
  const host = vi.fn<McpDeps["host"]>(
    over.host ?? (async () => ok({ data: catalog() as never, message: "m" })),
  );
  return { grants: async (): Promise<string | undefined> => granted, ...over, host };
};
const failure = (category: string, code: string) => ({ error: { category, code } });
const describedQueries = (host: ReturnType<typeof deps>["host"]) =>
  host.mock.calls.map(([query]) => query.kind);

describe("REQ-MCP-01 direct calls to hidden tools", () => {
  test.each(["self_update", "demo_go", "self_doctor", "self commands", ""])(
    "never dispatches %j",
    async (name) => {
      const subject = deps();

      expect(await callTool(subject, name, {})).toEqual(failure("NOT_FOUND", "COMMAND_NOT_FOUND"));
      expect(subject.host).not.toHaveBeenCalled();
    },
  );

  test("a reviewed identity whose metadata is incomplete is not invocable", async () => {
    const host = vi.fn(async () =>
      ok({ data: catalog([entry(["self", "describe"], { effects: "unknown" })]) as never }),
    );

    const result = await callTool(deps({ host }), "self_describe", { path: ["self"] });

    expect(result).toEqual(failure("NOT_FOUND", "COMMAND_NOT_FOUND"));
    expect(describedQueries(host)).toEqual(["commands"]);
  });
});

describe("REQ-MCP-02 authorization and containment on every call", () => {
  test("invalid arguments never reach dispatch", async () => {
    const subject = deps();

    expect(await callTool(subject, "self_describe", { path: ["--x"] })).toEqual(
      failure("VALIDATION", "SCHEMA_VALIDATION_FAILED"),
    );
    expect(subject.host).not.toHaveBeenCalled();
  });

  test("a grant revoked after listing denies without dispatch or cached result", async () => {
    let text: string | undefined = granted;
    const subject = deps({ grants: async () => text });
    expect(await listTools(subject)).toHaveLength(2);
    expect(await callTool(subject, "self_commands", {})).toEqual({ ok: catalog() });
    text = JSON.stringify({ version: 1, tools: [] });
    subject.host.mockClear();

    expect(await callTool(subject, "self_commands", {})).toEqual(
      failure("AUTH", "CAPABILITY_DENIED"),
    );
    expect(subject.host).not.toHaveBeenCalled();
    expect(await listTools(subject)).toEqual([]);
  });

  test("an unreadable grants file is unavailable consent", async () => {
    const subject = deps({ grants: () => Promise.reject(new Error("EACCES /secret/path")) });

    expect(await callTool(subject, "self_commands", {})).toEqual(
      failure("AUTH", "CAPABILITY_DENIED"),
    );
    expect(subject.host).not.toHaveBeenCalled();
  });

  test("output that violates its schema is refused without echoing it", async () => {
    const data = { ...catalog(), token: "synthetic-token-value" } as never;
    const result = await callTool(deps({ host: async () => ok({ data }) }), "self_commands", {});

    expect(result).toEqual(failure("INTERNAL", "UNEXPECTED_FAILURE"));
  });

  test("a typed host failure keeps only its category and code", async () => {
    const host: McpDeps["host"] = async () =>
      err(cliError.notFound("COMMAND_NOT_FOUND", "segredo /home/u", { hint: "raw" }));

    expect(await callTool(deps({ host }), "self_commands", {})).toEqual(
      failure("NOT_FOUND", "COMMAND_NOT_FOUND"),
    );
  });

  test("a thrown host failure is redacted", async () => {
    const host: McpDeps["host"] = () => Promise.reject(new Error("raw stderr with secret"));

    expect(await callTool(deps({ host }), "self_commands", {})).toEqual(
      failure("INTERNAL", "UNEXPECTED_FAILURE"),
    );
    expect(await listTools(deps({ host }))).toEqual([]);
  });
});
