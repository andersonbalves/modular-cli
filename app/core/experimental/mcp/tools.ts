/** The reviewed tools and the pure selection over the host catalog (REQ-MCP-01, REQ-MCP-02). */
import type { HostQuery } from "@modular-cli/module-api";
import { matches, object, type ObjectSchema, type Schema } from "./schema.ts";

export interface Tool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: ObjectSchema;
  readonly outputSchema: ObjectSchema;
}

interface ReviewedTool extends Tool {
  /** The host command this tool is, and the output the catalog must declare for it. */
  readonly identity: string;
  readonly outputs: "catalog" | "command";
  readonly query: (args: Record<string, unknown>) => HostQuery;
}

const text: Schema = { type: "string" };
const flag: Schema = { type: "boolean" };
const list = (items: Schema): Schema => ({ type: "array", items });

const command = object(
  {
    path: list(text),
    summary: text,
    origin: object(
      {
        kind: { type: "string", enum: ["host", "builtin", "installed"] },
        addonId: text,
        packageName: text,
      },
      { version: text },
    ),
    arguments: list(object({ name: text, required: flag, variadic: flag }, { description: text })),
    options: list(
      object(
        {
          name: text,
          type: { type: "string", enum: ["string", "number", "boolean"] },
          required: flag,
        },
        { short: text, description: text },
      ),
    ),
    outputs: { type: "string", enum: ["health-report", "catalog", "command", "unknown"] },
    requirements: object({ auth: flag, env: list(text) }),
    effects: { type: "string", enum: ["read-only", "unknown"] },
  },
  { description: text, examples: list(text) },
);

const header = { catalogVersion: { type: "integer", const: 1 } as const, partial: flag };

/** A command path segment: never an option, a separator or a shell fragment. */
const segment: Schema = { type: "string", pattern: "^[a-z0-9][a-z0-9-]*$", maxLength: 64 };

export const REVIEWED_TOOLS: readonly ReviewedTool[] = [
  {
    name: "self_commands",
    identity: "self commands",
    outputs: "catalog",
    description: "Lists the CLI commands visible to the host (read-only).",
    inputSchema: object({}),
    outputSchema: object({
      ...header,
      commands: list(command),
      diagnostics: list(object({ code: text }, { packageName: text })),
    }),
    query: () => ({ kind: "commands" }),
  },
  {
    name: "self_describe",
    identity: "self describe",
    outputs: "command",
    description: "Describes one visible command by its path (read-only).",
    inputSchema: object({ path: { type: "array", items: segment, minItems: 1, maxItems: 8 } }),
    outputSchema: object({ ...header, command }),
    query: (args) => ({ kind: "describe", path: args["path"] as string[] }),
  },
];

const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};

/**
 * Allowed names ∩ host identities of the catalog that declare a read-only effect and the reviewed
 * output. Anything missing or unknown drops the tool.
 */
export const selectTools = (catalog: unknown, allowlist: readonly string[]): readonly Tool[] => {
  const { commands } = record(catalog);
  if (!Array.isArray(commands)) return [];
  const eligible = new Map(
    commands.map(record).flatMap((entry) => {
      const { path, origin, effects, outputs } = entry;
      return Array.isArray(path) && record(origin)["kind"] === "host" && effects === "read-only"
        ? [[path.join(" "), outputs] as const]
        : [];
    }),
  );
  return REVIEWED_TOOLS.filter(
    (tool) => allowlist.includes(tool.name) && eligible.get(tool.identity) === tool.outputs,
  ).map(({ name, description, inputSchema, outputSchema }) => ({
    name,
    description,
    inputSchema,
    outputSchema,
  }));
};

export type DecodedCall =
  | { readonly kind: "call"; readonly query: HostQuery }
  | { readonly kind: "unknown-tool" }
  | { readonly kind: "invalid-arguments" };

export const decodeCall = (name: string, args: unknown): DecodedCall => {
  const tool = REVIEWED_TOOLS.find((candidate) => candidate.name === name);
  if (tool === undefined) return { kind: "unknown-tool" };
  const given = args ?? {};
  return matches(tool.inputSchema, given)
    ? { kind: "call", query: tool.query(given as Record<string, unknown>) }
    : { kind: "invalid-arguments" };
};
