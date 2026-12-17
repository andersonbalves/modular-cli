/** Authorization, dispatch and containment of one MCP request (REQ-MCP-02). Flow: `mcp.flow.mmd`. */
import type { HostQuery } from "@modular-cli/module-api";
import type { CliError, HeadlessOutput, Result } from "@modular-cli/sdk";
import { decodeGrants } from "./grants.ts";
import { matches } from "./schema.ts";
import { decodeCall, REVIEWED_TOOLS, selectTools, type Tool } from "./tools.ts";

export interface McpDeps {
  /** The host's read-only query; it validates the policy on every call. */
  readonly host: (query: HostQuery) => PromiseLike<Result<HeadlessOutput, CliError>>;
  /** Text of the grants file, read on every request. */
  readonly grants: () => Promise<string | undefined>;
}

export type CallResult =
  | { readonly ok: unknown }
  | { readonly error: { readonly category: string; readonly code: string } };

const failed = (category: string, code: string): CallResult => ({ error: { category, code } });
const hidden = () => failed("NOT_FOUND", "COMMAND_NOT_FOUND");
const unexpected = () => failed("INTERNAL", "UNEXPECTED_FAILURE");

const granted = (deps: McpDeps): Promise<readonly string[]> =>
  deps.grants().then(decodeGrants, () => []);

/** Never raises and keeps only category and code of a failure: no message, hint or cause. */
const query = async (deps: McpDeps, request: HostQuery): Promise<CallResult> => {
  try {
    const result = await deps.host(request);
    return result.isErr()
      ? failed(result.error.category, result.error.code)
      : { ok: result.value.data };
  } catch {
    return unexpected();
  }
};

export const listTools = async (deps: McpDeps): Promise<readonly Tool[]> => {
  const allowed = await granted(deps);
  if (allowed.length === 0) return [];
  const catalog = await query(deps, { kind: "commands" });
  return "ok" in catalog ? selectTools(catalog.ok, allowed) : [];
};

export const callTool = async (deps: McpDeps, name: string, args: unknown): Promise<CallResult> => {
  const call = decodeCall(name, args);
  if (call.kind === "unknown-tool") return hidden();
  if (call.kind === "invalid-arguments") return failed("VALIDATION", "SCHEMA_VALIDATION_FAILED");
  if (!(await granted(deps)).includes(name)) return failed("AUTH", "CAPABILITY_DENIED");

  const catalog = await query(deps, { kind: "commands" });
  if (!("ok" in catalog)) return catalog;
  if (selectTools(catalog.ok, [name]).length === 0) return hidden();

  const result = await query(deps, call.query);
  if (!("ok" in result)) return result;
  const { outputSchema } = REVIEWED_TOOLS.find((tool) => tool.name === name)!;
  return matches(outputSchema, result.ok) ? result : unexpected();
};
