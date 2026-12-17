/**
 * Explicit development entry, after `pnpm run build`:
 * `node experimental/mcp/bin.ts --grants <file>`. It serves stdio only and ships nowhere.
 */
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { wire } from "../../packages/cli/dist/bootstrap/wire.js";
import { createMcpServer } from "./server.ts";

const manifest = JSON.parse(
  await readFile(new URL("../../packages/cli/package.json", import.meta.url), "utf8"),
) as { version: string; dependencies: Record<string, string> };

const flag = process.argv.indexOf("--grants");
const grantsFile = flag === -1 ? undefined : process.argv[flag + 1];

// stdout belongs to the protocol, so the host writes nothing there.
const { engine, version } = await wire({
  env: process.env,
  cwd: process.cwd(),
  platform: process.platform,
  userHome: homedir(),
  version: manifest.version,
  sdkVersion: (manifest.dependencies["@modular-cli/sdk"] ?? "0.0.0").replace(/-.*/, ""),
  stdinIsTty: false,
  stdoutIsTty: false,
  stdout: () => {},
  stderr: (text) => void process.stderr.write(text),
});

await createMcpServer({
  host: (query) => engine.hostQuery({ query, cliVersion: version }),
  // Without the file argument there is no way to consent, so every call is denied.
  grants: async () => (grantsFile === undefined ? undefined : readFile(grantsFile, "utf8")),
}).connect(new StdioServerTransport());
