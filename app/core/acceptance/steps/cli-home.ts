import { Given, Then } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import { access, chmod, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { EXAMPLES_DIR, makeHome } from "./support/harness.ts";
import type { CliWorld } from "./support/world.ts";

Given("um diretório da CLI com os addons de fixture instalados", async function (this: CliWorld) {
  this.home = await makeHome(true);
  this.env["MODULAR_CLI_HOME"] = this.home;
});

/** A path inside an empty home: nothing exists there until something creates it. */
Given("um diretório da CLI inexistente", async function (this: CliWorld) {
  this.homeParent = await makeHome(false);
  this.home = join(this.homeParent, "inexistente");
  this.env["MODULAR_CLI_HOME"] = this.home;
});

Then("o diretório da CLI continua inexistente", async function (this: CliWorld) {
  await assert.rejects(stat(this.cliHome));
});

/** Every entry with its modification time and content, so any write shows. */
const photograph = async (home: string): Promise<string> => {
  const entries = await readdir(home, { recursive: true, withFileTypes: true });
  const lines = await Promise.all(
    entries.map(async (entry) => {
      const path = join(entry.parentPath, entry.name);
      const content = entry.isFile() ? await readFile(path, "base64") : "";
      const modified = entry.isSymbolicLink() ? 0 : (await stat(path)).mtimeMs;
      return `${path}|${modified}|${content}`;
    }),
  );
  return lines.sort().join("\n");
};

const pictures = new WeakMap<CliWorld, string>();

Given("um retrato do diretório da CLI", async function (this: CliWorld) {
  pictures.set(this, await photograph(this.cliHome));
});

Then("o diretório da CLI continua igual ao retrato", async function (this: CliWorld) {
  assert.ok((await photograph(this.cliHome)) === pictures.get(this), "o diretório da CLI mudou");
});

Given("um diretório da CLI vazio", async function (this: CliWorld) {
  this.home = await makeHome(false);
  this.env["MODULAR_CLI_HOME"] = this.home;
});

Given(
  "a variável de ambiente {string} com o valor {string}",
  function (this: CliWorld, name: string, value: string) {
    this.env[name] = value;
  },
);

Given(
  "o arquivo {string} do diretório da CLI com o conteúdo:",
  async function (this: CliWorld, relative: string, content: string) {
    const target = join(this.cliHome, relative);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  },
);

Given(
  "o diretório {string} da CLI é um addon em desenvolvimento",
  function (this: CliWorld, relative: string) {
    this.env["MODULAR_CLI_DEV_ADDONS"] = join(this.cliHome, relative);
  },
);

/** One of `app/addons-examples/packages`, built (`pnpm --dir app/addons-examples run build`). */
Given(
  "o addon de exemplo {string} é um addon em desenvolvimento",
  function (this: CliWorld, name: string) {
    this.env["MODULAR_CLI_DEV_ADDONS"] = join(EXAMPLES_DIR, name);
  },
);

Given(
  "o arquivo {string} do diretório da CLI com permissão {string}",
  async function (this: CliWorld, relative: string, mode: string) {
    await chmod(join(this.cliHome, relative), parseInt(mode, 8));
  },
);

Given("o diretório da CLI não é gravável", async function (this: CliWorld) {
  await chmod(this.cliHome, 0o500);
});

Then(
  "o arquivo {string} do diretório da CLI existe",
  async function (this: CliWorld, relative: string) {
    await stat(join(this.cliHome, relative));
  },
);

Then(
  "o arquivo {string} do diretório da CLI não existe",
  async function (this: CliWorld, relative: string) {
    await assert.rejects(stat(join(this.cliHome, relative)));
  },
);

Then(
  "o arquivo {string} do diretório da CLI é um JSON válido",
  async function (this: CliWorld, relative: string) {
    JSON.parse(await readFile(join(this.cliHome, relative), "utf8"));
  },
);

Then(
  "o arquivo {string} do diretório da CLI contém {string}",
  async function (this: CliWorld, relative: string, text: string) {
    const content = await readFile(join(this.cliHome, relative), "utf8");
    assert.ok(content.includes(text), `${relative} não contém "${text}"`);
  },
);

Then(
  "o arquivo {string} do diretório da CLI não contém {string}",
  async function (this: CliWorld, relative: string, text: string) {
    const content = await readFile(join(this.cliHome, relative), "utf8");
    assert.ok(!content.includes(text), `${relative} contém "${text}"`);
  },
);

Then(
  "o diretório {string} da CLI não tem arquivos temporários",
  async function (this: CliWorld, relative: string) {
    const names = await readdir(join(this.cliHome, relative));
    assert.deepEqual(
      names.filter((name) => name.startsWith(".tmp-")),
      [],
    );
  },
);

Given(
  "o arquivo {string} da CLI com o conteúdo {string}",
  async function (this: CliWorld, path: string, content: string) {
    const target = join(this.cliHome, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  },
);

Then("o arquivo {string} existe na CLI", async function (this: CliWorld, path: string) {
  await access(join(this.cliHome, path));
});

Then("o arquivo {string} não existe na CLI", async function (this: CliWorld, path: string) {
  const exists = await access(join(this.cliHome, path)).then(
    () => true,
    () => false,
  );
  if (exists) throw new Error(`O arquivo ${path} ainda existe na CLI.`);
});

Then(
  "o arquivo {string} da CLI contém {string}",
  async function (this: CliWorld, path: string, text: string) {
    const content = await readFile(join(this.cliHome, path), "utf8");
    if (!content.includes(text)) throw new Error(`${path} não contém ${text}.`);
  },
);
