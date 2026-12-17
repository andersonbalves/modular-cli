import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { mapCommandReference } from "../../../domain/documentation/reference/map-reference.ts";
import type { CaptureWorkspace } from "../capture/prepare.ts";

async function json(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    throw new Error(`reference: missing or invalid source ${path.split("/").slice(-3).join("/")}`);
  }
}

/** Read built manifest data only; do not call command loaders. */
export async function generateReference(workspace: CaptureWorkspace): Promise<void> {
  const root = workspace.snapshot;
  const docs = join(root, "app/docs");
  const generated = join(docs, "generated");
  const builtinPath = join(root, "app/core/packages/cli/dist/bootstrap/builtin-manifests.json");
  const builtins = await json(builtinPath);
  if (typeof builtins !== "object" || builtins === null || Array.isArray(builtins))
    throw new Error("reference: malformed built-in manifests");
  const addonPath = join(root, "app/addons-examples/packages/hello/dist/index.js");
  let imported: unknown;
  try {
    imported = (await import(pathToFileURL(addonPath).href)).default;
  } catch {
    throw new Error("reference: cannot read built Hello manifest");
  }
  const sourceSchema = z.object({
    id: z.string(),
    apiVersion: z.number(),
    description: z.string(),
    commandPrefix: z.string().optional(),
    permissions: z.unknown().optional(),
    configFields: z.array(z.unknown()).optional(),
    commands: z.array(
      z.object({
        path: z.array(z.string()),
        summary: z.string(),
        description: z.string().optional(),
        examples: z.array(z.string()).optional(),
        args: z.array(z.unknown()).optional(),
        options: z.array(z.unknown()).optional(),
      }),
    ),
  });
  const decoded = sourceSchema.safeParse(imported);
  if (!decoded.success) throw new Error("reference: malformed Hello manifest");
  const raw = decoded.data;
  const hello = {
    id: raw.id,
    apiVersion: raw.apiVersion,
    description: raw.description,
    ...(raw.commandPrefix === undefined ? {} : { commandPrefix: raw.commandPrefix }),
    permissions: raw.permissions ?? {},
    configFields: raw.configFields ?? [],
    commands: raw.commands.map((command) => ({
      path: command.path,
      summary: command.summary,
      ...(command.description === undefined ? {} : { description: command.description }),
      ...(command.examples === undefined ? {} : { examples: command.examples }),
      args: command.args ?? [],
      options: command.options ?? [],
    })),
  };
  const pages = mapCommandReference({ ...builtins, "@modular-cli/addon-hello": hello });
  if (pages.isErr()) throw new Error(`reference: ${pages.error.source}: ${pages.error.reason}`);
  await writeFile(join(generated, "commands.json"), JSON.stringify(pages.value, null, 2) + "\n");

  const cliHome = join(workspace.root, "reference-cli-home");
  await mkdir(cliHome);
  await writeFile(
    join(cliHome, "config.yaml"),
    "cli:\n  telemetry:\n    enabled: false\n  showFarewell: false\n",
  );
  const help = await workspace.run(
    process.execPath,
    [join(root, "app/core/packages/cli/dev/bin-dev.mjs"), "--help"],
    join(root, "app/core"),
    "reference: CLI help",
    30_000,
    1024 * 1024,
    { MODULAR_CLI_HOME: cliHome },
  );
  if (!help.trim()) throw new Error("reference: CLI help is empty");
  await writeFile(join(generated, "cli-help.txt"), help);

  const tool = join(docs, "tools/typedoc");
  await workspace.run("pnpm", ["install", "--frozen-lockfile"], tool, "reference: install TypeDoc");
  const entries = [
    ["sdk", "app/api/packages/sdk/dist/index.d.ts"],
    ["sdk-testing", "app/api/packages/sdk/dist/testing.d.ts"],
    ["tui-components", "app/api/packages/tui-components/dist/index.d.ts"],
  ] as const;
  for (const [name, file] of entries) {
    const entry = join(root, file);
    try {
      await readFile(entry);
    } catch {
      throw new Error(`reference: missing public declaration ${file}`);
    }
    const config = join(generated, `${name}.tsconfig.json`);
    const output = join(docs, "public/generated/reference", name);
    await writeFile(
      config,
      JSON.stringify({
        compilerOptions: {
          target: "ES2022",
          module: "NodeNext",
          moduleResolution: "NodeNext",
          skipLibCheck: true,
        },
        files: [entry],
      }),
    );
    await workspace.run(
      "pnpm",
      [
        "exec",
        "typedoc",
        "--entryPoints",
        entry,
        "--tsconfig",
        config,
        "--json",
        join(generated, `${name}.json`),
        "--out",
        output,
        "--name",
        name,
      ],
      tool,
      `reference: TypeDoc ${name}`,
      180_000,
    );
    const exported = await json(join(generated, `${name}.json`));
    if (
      typeof exported !== "object" ||
      exported === null ||
      !("children" in exported) ||
      !Array.isArray(exported.children) ||
      exported.children.length === 0
    )
      throw new Error(`reference: TypeDoc ${name} returned no public exports`);
    try {
      await readFile(join(output, "index.html"));
    } catch {
      throw new Error(`reference: TypeDoc ${name} produced no index`);
    }
  }
}
