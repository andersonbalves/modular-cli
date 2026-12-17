// Drives the development stdio entry with a real local MCP client over a temporary CLI home.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { After, Given, Then, When } from "@cucumber/cucumber";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const core = join(import.meta.dirname, "../..");

interface McpWorld {
  root?: string;
  home?: string;
  client?: Client;
  tools?: string[];
  result?: any;
  before?: string;
}

const names = (text: string): string[] =>
  text
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);
const grantsFile = (world: McpWorld): string => join(world.root!, "grants.json");
const grant = (world: McpWorld, tools: string): void =>
  writeFileSync(grantsFile(world), JSON.stringify({ version: 1, tools: names(tools) }));

/** Every file under the CLI home with its content, so any write shows up. */
const snapshot = (dir: string, base = dir): string => {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return "(absent)";
  }
  return entries
    .sort()
    .map((name) => {
      const path = join(dir, name);
      return statSync(path).isDirectory()
        ? `${relative(base, path)}/\n${snapshot(path, base)}`
        : `${relative(base, path)}=${readFileSync(path, "utf8")}\n`;
    })
    .join("");
};

const environment = (world: McpWorld): Record<string, string> => ({
  PATH: process.env["PATH"] ?? "",
  HOME: world.root!,
  MODULAR_CLI_HOME: world.home!,
});

const connected = async (world: McpWorld): Promise<Client> => {
  if (world.client !== undefined) return world.client;
  const client = new Client({ name: "experimental-suite", version: "0.0.0" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [join(core, "experimental/mcp/bin.ts"), "--grants", grantsFile(world)],
      env: environment(world),
    }),
  );
  return (world.client = client);
};

const call = async (world: McpWorld, name: string, args: Record<string, unknown> = {}) => {
  world.result = await (await connected(world)).callTool({ name, arguments: args });
};

Given("um diretório da CLI temporário", function (this: McpWorld) {
  this.root = mkdtempSync(join(tmpdir(), "mcp-"));
  this.home = join(this.root, "home");
  this.before = snapshot(this.home);
});

Given("um arquivo de grants com {string}", function (this: McpWorld, tools: string) {
  grant(this, tools);
});

Given("que o arquivo de configuração da CLI não pode ser lido", function (this: McpWorld) {
  // A directory where a file is expected: reading it fails for any user, root included.
  mkdirSync(join(this.home!, "config.yaml"), { recursive: true });
  this.before = snapshot(this.home!);
});

When("o arquivo de grants passa a conter {string}", function (this: McpWorld, tools: string) {
  grant(this, tools);
});

const list = async function (this: McpWorld) {
  this.tools = (await (await connected(this)).listTools()).tools.map((tool) => tool.name);
};
Given("o cliente MCP já listou as tools", list);
When("o cliente MCP lista as tools", list);

When("o cliente MCP chama {string}", function (this: McpWorld, name: string) {
  return call(this, name);
});

When(
  "o cliente MCP chama {string} com o caminho {string}",
  function (this: McpWorld, name: string, path: string) {
    return call(this, name, { path: path.split(" ") });
  },
);

Then("as tools listadas são {string}", function (this: McpWorld, expected: string) {
  assert.deepEqual(this.tools, names(expected));
});

Then("o resultado é igual ao de {string}", function (this: McpWorld, command: string) {
  const bin = join(core, "packages/cli/dist/bin.js");
  const cli = spawnSync(process.execPath, [bin, ...command.split(" ")], {
    env: environment(this),
    encoding: "utf8",
  });
  assert.equal(cli.status, 0, cli.stderr);
  assert.notEqual(this.result.isError, true);
  assert.deepEqual(this.result.structuredContent, JSON.parse(cli.stdout).data);
});

Then("a chamada falha com {string}", function (this: McpWorld, code: string) {
  assert.equal(this.result.isError, true);
  const [category, name] = code.split("/");
  assert.deepEqual(JSON.parse(this.result.content[0].text), {
    error: { category, code: name },
  });
});

Then("a sessão continua respondendo", async function (this: McpWorld) {
  assert.equal((await (await connected(this)).listTools()).tools.length, 2);
});

Then("o diretório da CLI continua inalterado", function (this: McpWorld) {
  assert.equal(snapshot(this.home!), this.before);
});

After(async function (this: McpWorld) {
  await this.client?.close();
  if (this.root !== undefined) rmSync(this.root, { recursive: true, force: true });
});
