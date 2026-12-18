import { err, ok, type Result } from "neverthrow";
import { z } from "zod";

const segment = z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);
const argument = z.strictObject({
  name: segment,
  description: z.string().optional(),
  required: z.boolean().optional(),
  variadic: z.boolean().optional(),
});
const option = z.strictObject({
  name: segment,
  short: z.string().length(1).optional(),
  description: z.string().optional(),
  type: z.enum(["boolean", "number", "string"]),
  required: z.boolean().optional(),
});
const command = z.strictObject({
  path: z.array(segment).min(1),
  summary: z.string().min(1),
  description: z.string().optional(),
  examples: z.array(z.string()).optional(),
  args: z.array(argument),
  options: z.array(option),
});
const manifest = z.strictObject({
  id: segment,
  apiVersion: z.number().int().positive(),
  description: z.string(),
  commandPrefix: segment.optional(),
  commands: z.array(command),
  permissions: z.strictObject({
    auth: z.boolean().optional(),
    env: z.array(z.string()).optional(),
  }),
  configFields: z.array(
    z.strictObject({
      key: z.string(),
      description: z.string(),
      type: z.enum(["string", "number", "boolean"]),
      required: z.boolean().optional(),
      secret: z.boolean().optional(),
    }),
  ),
});
const schema = z.record(z.string().min(1), manifest);

export type CommandPage = Readonly<{
  route: string;
  title: string;
  addon: string;
  summary: string;
  description?: string;
  args: z.infer<typeof argument>[];
  options: z.infer<typeof option>[];
  examples: string[];
}>;
export type ReferenceFailure = Readonly<{ kind: "invalid-source"; source: string; reason: string }>;

/** Map already-extracted public manifest data without invoking any command loader. */
export function mapCommandReference(
  input: unknown,
): Result<readonly CommandPage[], ReferenceFailure> {
  const decoded = schema["~standard"].validate(input);
  if (decoded instanceof Promise || !("value" in decoded))
    return err({
      kind: "invalid-source",
      source: "public manifests",
      reason: "missing, malformed or unsupported metadata",
    });
  if (Object.keys(decoded.value).length === 0)
    return err({
      kind: "invalid-source",
      source: "public manifests",
      reason: "no manifests supplied",
    });
  const seen = new Set<string>();
  const pages: CommandPage[] = [];
  for (const [name, addon] of Object.entries(decoded.value)) {
    for (const entry of addon.commands) {
      const route = entry.path.join("/");
      if (seen.has(route))
        return err({
          kind: "invalid-source",
          source: name,
          reason: `duplicate command route: ${route}`,
        });
      seen.add(route);
      const optionNames = entry.options.map((item) => item.name);
      const argNames = entry.args.map((item) => item.name);
      if (
        new Set(optionNames).size !== optionNames.length ||
        new Set(argNames).size !== argNames.length
      )
        return err({
          kind: "invalid-source",
          source: name,
          reason: `duplicate argument or option: ${route}`,
        });
      pages.push({
        route,
        title: entry.path.join(" "),
        addon: addon.id,
        summary: entry.summary,
        ...(entry.description === undefined ? {} : { description: entry.description }),
        args: entry.args.map((arg) => ({ ...arg })),
        options: entry.options.map((item) => ({ ...item })),
        examples: [...(entry.examples ?? [])],
      });
    }
  }
  return ok(pages.sort((a, b) => a.route.localeCompare(b.route, "en")));
}

export function groupCommandPages(pages: readonly CommandPage[]) {
  return Object.entries(Object.groupBy(pages, (page) => page.route.split("/")[0]));
}
