import { Given } from "@cucumber/cucumber";
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { makeHome } from "./support/harness.ts";
import type { CliWorld } from "./support/world.ts";

Given("um diretório da CLI com os addons de fixture instalados", async function (this: CliWorld) {
  this.home = await makeHome(true);
  this.env["MODULAR_CLI_HOME"] = this.home;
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
  "o arquivo {string} do diretório da CLI com permissão {string}",
  async function (this: CliWorld, relative: string, mode: string) {
    await chmod(join(this.cliHome, relative), parseInt(mode, 8));
  },
);

Given("o diretório da CLI não é gravável", async function (this: CliWorld) {
  await chmod(this.cliHome, 0o500);
});
