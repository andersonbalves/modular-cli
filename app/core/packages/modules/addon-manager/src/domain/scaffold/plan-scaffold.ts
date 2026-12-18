import {
  cliError,
  err,
  isReservedRoot,
  isValidAddonId,
  ok,
  type CliError,
  type Result,
} from "@modular-cli/sdk";
import type { ScaffoldFile } from "@modular-cli/module-api";
import validatePackageName from "validate-npm-package-name";

export interface ScaffoldInput {
  readonly id: string;
  readonly packageName: string;
  readonly description: string;
  readonly commandPrefix: string;
  readonly hostSdkVersion: string;
}

const peerRangeFrom = (version: string): string => {
  const clean = version.trim();
  const base = clean.split("-")[0] ?? "0.1.0";
  const [major, minor] = base.split(".");
  if (major === "0") return `^0.${minor ?? "1"}.0`;
  return `^${major ?? "1"}.0.0`;
};

/**
 * Validates scaffold inputs against SDK rules (id, reserved command root, npm package name)
 * and builds the deterministic file plan for `init addon` (REQ-SCAF-01, REQ-SCAF-02).
 */
export const planAddonScaffold = (
  input: ScaffoldInput,
): Result<readonly ScaffoldFile[], CliError> => {
  if (!isValidAddonId(input.id)) {
    return err(
      cliError.validation(
        "INVALID_ADDON_ID",
        `ID de addon inválido: ${input.id}. Use minúsculas, números e hífens.`,
        { details: { id: input.id } },
      ),
    );
  }

  if (!validatePackageName(input.packageName).validForNewPackages) {
    return err(
      cliError.validation(
        "INVALID_PACKAGE_NAME",
        `Nome de pacote npm inválido: ${input.packageName}.`,
        { details: { packageName: input.packageName } },
      ),
    );
  }

  if (isReservedRoot(input.commandPrefix)) {
    return err(
      cliError.validation(
        "RESERVED_COMMAND_ROOT",
        `O prefixo de comando "${input.commandPrefix}" é reservado pela CLI.`,
        { details: { prefix: input.commandPrefix } },
      ),
    );
  }

  if (!/^[a-z][a-z0-9-]*$/.test(input.commandPrefix)) {
    return err(
      cliError.validation(
        "INVALID_COMMAND_PREFIX",
        `Prefixo de comando inválido: ${input.commandPrefix}.`,
        { details: { prefix: input.commandPrefix } },
      ),
    );
  }

  const peerRange = peerRangeFrom(input.hostSdkVersion);
  const pkgJson = {
    name: input.packageName,
    version: "0.1.0",
    description: input.description,
    license: "MIT",
    type: "module",
    exports: {
      ".": {
        types: "./dist/index.d.ts",
        default: "./dist/index.js",
      },
    },
    files: ["dist"],
    scripts: {
      build: "tsc -p tsconfig.json",
      dev: "tsc -p tsconfig.json --watch --preserveWatchOutput",
      typecheck: "tsc -p tsconfig.json --noEmit",
      lint: "oxlint src && node scripts/check-terminal-writes.mjs",
      test: "vitest run",
    },
    peerDependencies: {
      "@modular-cli/sdk": peerRange,
      "@modular-cli/tui-components": peerRange,
      ink: "^8.0.0",
      react: "^19.3.1",
    },
    devDependencies: {
      "@modular-cli/sdk": input.hostSdkVersion,
      "@modular-cli/tui-components": input.hostSdkVersion,
      "@types/react": "^19.3.3",
      ink: "^8.0.0",
      oxlint: "^1.59.0",
      react: "^19.3.1",
      typescript: "^5.9.0",
      vitest: "^5.1.2",
    },
  };

  const tsconfig = {
    compilerOptions: {
      target: "ES2024",
      module: "NodeNext",
      moduleResolution: "NodeNext",
      jsx: "react-jsx",
      strict: true,
      noUncheckedIndexedAccess: true,
      exactOptionalPropertyTypes: true,
      declaration: true,
      sourceMap: true,
      rootDir: "src",
      outDir: "dist",
      skipLibCheck: true,
    },
    include: ["src"],
    exclude: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  };

  const domainFile = `export interface GreetingResult {
  readonly message: string;
  readonly target: string;
}

export const buildGreeting = (name: string | undefined): GreetingResult => {
  const target = name && name.trim().length > 0 ? name.trim() : "mundo";
  return { target, message: \`Olá, \${target}! (\${"${input.id}"})\` };
};
`;

  const headlessFile = `import { ok, type HeadlessModule } from "@modular-cli/sdk";
import { buildGreeting } from "../../domain/greeting.js";

// The Host renders \`blocks\` and owns the terminal: report waits through \`ui\`, never with \`console\`.
export const execute: HeadlessModule["execute"] = (input, context) => {
  const spinner = context.ui.spinner("Preparando a saudação…");
  const name = typeof input.args["name"] === "string" ? input.args["name"] : undefined;
  const greeting = buildGreeting(name);
  spinner.stop();
  return ok({
    data: { target: greeting.target, message: greeting.message },
    blocks: [{ kind: "status", level: "success", text: greeting.message }],
  });
};
`;

  const tuiFile = `import { Panel, Stack, Text } from "@modular-cli/tui-components";
import type { TuiViewProps } from "@modular-cli/sdk";
import { useEffect } from "react";
import { buildGreeting } from "../domain/greeting.js";

export const View = ({ input, onExit }: TuiViewProps) => {
  const name = typeof input.args["name"] === "string" ? input.args["name"] : undefined;
  const greeting = buildGreeting(name);

  useEffect(() => {
    const timer = setTimeout(() => onExit(0), 10);
    return () => clearTimeout(timer);
  }, [onExit]);

  return (
    <Stack>
      <Panel title="${input.id}">
        <Text>{greeting.message}</Text>
      </Panel>
    </Stack>
  );
};
`;

  const indexFile = `import { defineAddon, defineCommand, tuiWhenFlag } from "@modular-cli/sdk";

export default defineAddon({
  id: "${input.id}",
  name: "${input.id}",
  version: "0.1.0",
  apiVersion: 1,
  description: ${JSON.stringify(input.description)},
  commandPrefix: "${input.commandPrefix}",
  commands: [
    defineCommand({
      path: ["${input.commandPrefix}", "hello"],
      summary: "Executa um comando de exemplo",
      args: [{ name: "name", description: "Nome para saudar" }],
      options: [{ name: "interactive", description: "Abrir interface interativa", type: "boolean" }],
      resolveMode: tuiWhenFlag("interactive"),
      loadHeadless: () => import("./adapters/inbound/hello.headless.js"),
      loadTui: () => import("./tui/HelloView.js"),
    }),
  ],
});
`;

  const testFile = `import {
  createTestContext,
  renderBlocks,
  runCommand,
  verifyAddon,
} from "@modular-cli/sdk/testing";
import { describe, expect, test } from "vitest";
import manifest from "./index.js";

describe("${input.id} addon", () => {
  test("executes hello command in headless mode", async () => {
    const context = createTestContext({ addonId: "${input.id}" });
    const command = manifest.commands[0]!;
    const result = await runCommand(command, context, {
      args: { name: "dev" },
      options: {},
    });
    expect(result.isOk()).toBe(true);
    expect(renderBlocks(result._unsafeUnwrap().blocks ?? [])).toContain("Olá, dev!");
    expect(context.captures.ui.map((event) => event.type)).toEqual([
      "spinner.start",
      "spinner.stop",
    ]);
  });

  test("conforms to the visual identity: valid blocks and no direct terminal writes", async () => {
    const report = await verifyAddon({
      manifest,
      fixtures: [
        {
          command: ["${input.commandPrefix}", "hello"],
          input: { args: { name: "dev" }, options: {} },
          expect: { ok: true },
        },
      ],
    });
    const status = (id: string) => report.checks.find((check) => check.id === id)?.status;
    expect(status("headless")).toBe("passed");
    expect(status("blocks")).toBe("passed");
    expect(status("terminal-writes")).toBe("passed");
  });
});
`;

  const readmeFile = `# ${input.packageName}

${input.description}

## Desenvolvimento

\`\`\`sh
pnpm install
pnpm run typecheck
pnpm run lint
pnpm test
\`\`\`

Para testar localmente na CLI:

\`\`\`sh
MODULAR_CLI_DEV_ADDONS=$(pwd) modular-cli ${input.commandPrefix} hello
\`\`\`

### Ciclo de desenvolvimento com dois terminais

Em um terminal, recompile a cada alteração:

\`\`\`sh
pnpm run dev
\`\`\`

No outro, deixe a CLI reexecutar o comando sempre que o \`dist\` mudar:

\`\`\`sh
MODULAR_CLI_DEV_ADDONS=$(pwd) modular-cli --watch ${input.commandPrefix} hello
\`\`\`

Ctrl+C cancela a execução em andamento; com a CLI aguardando, encerra o modo de observação. Em sistemas de arquivos que não emitem eventos (por exemplo, discos montados no WSL), defina \`MODULAR_CLI_WATCH_INTERVAL=500\` para observar por varredura. O \`--watch\` não funciona em CI.
`;

  const oxlintrc = {
    $schema: "./node_modules/oxlint/configuration_schema.json",
    rules: { "no-console": "error" },
    overrides: [
      {
        files: ["src/tui/**", "src/**/*.test.ts", "src/**/*.test.tsx"],
        rules: { "no-console": "off" },
      },
    ],
  };

  const terminalWritesScript = `import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Headless code never writes to the terminal: return blocks and use \`context.ui\` (REQ-SCAF-04).
const FORBIDDEN = /\\bprocess\\s*\\.\\s*(?:stdout|stderr)\\b|\\bconsole\\s*\\./u;
const SKIPPED = /(?:^|\\/)tui\\/|\\.test\\.tsx?$/u;

const sources = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? sources(path) : /\\.tsx?$/u.test(path) ? [path] : [];
  });

const offenders = sources("src")
  .filter((file) => !SKIPPED.test(file.replaceAll("\\\\", "/")))
  .flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\\n")
      .flatMap((line, index) =>
        FORBIDDEN.test(line) ? [file + ":" + (index + 1) + " writes to the terminal directly"] : [],
      ),
  );

if (offenders.length > 0) {
  console.error(offenders.join("\\n"));
  process.exit(1);
}
`;

  const agentsFile = `# ${input.packageName} (agent guide)

Addon built for \`modular-cli\` following Flow-First FCIS.

- \`src/domain/\`: pure functions and models (zero I/O).
- \`src/adapters/inbound/\`: lazy-loaded headless command handlers.
- Headless handlers return \`blocks\` and report waits through \`context.ui\`; \`pnpm run lint\` rejects \`console\` and \`process.stdout\`.
- \`src/tui/\`: Ink TUI views using \`@modular-cli/tui-components\`.
- \`src/index.ts\`: \`defineAddon\` manifest (stage 1; keep lightweight).
`;

  return ok([
    { path: ".gitignore", content: "node_modules/\ndist/\n" },
    { path: "package.json", content: `${JSON.stringify(pkgJson, null, 2)}\n` },
    { path: "tsconfig.json", content: `${JSON.stringify(tsconfig, null, 2)}\n` },
    { path: ".oxlintrc.json", content: `${JSON.stringify(oxlintrc, null, 2)}\n` },
    { path: "scripts/check-terminal-writes.mjs", content: terminalWritesScript },
    { path: "src/domain/greeting.ts", content: domainFile },
    { path: "src/adapters/inbound/hello.headless.ts", content: headlessFile },
    { path: "src/tui/HelloView.tsx", content: tuiFile },
    { path: "src/index.ts", content: indexFile },
    { path: "src/index.test.ts", content: testFile },
    { path: "README.md", content: readmeFile },
    { path: "AGENTS.md", content: agentsFile },
  ]);
};
