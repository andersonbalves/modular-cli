import { Given, Then, When } from "@cucumber/cucumber";
import { access, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { NPMRC, REGISTRY, splitArguments } from "./support/harness.ts";
import type { CliWorld } from "./support/world.ts";

/** Installs `@modular-cli/cli@dev` from the local registry, as a user does with `npm i -g`. */
Given(
  "uma instalação global da CLI publicada no registro local",
  { timeout: 300_000 },
  async function (this: CliWorld) {
    const prefix = await mkdtemp(join(tmpdir(), "modular-cli-install-"));
    this.installPrefix = prefix;
    const installation = await this.start(
      "npm",
      [
        "--userconfig",
        NPMRC,
        "install",
        "-g",
        "--prefix",
        prefix,
        "--ignore-scripts",
        "--registry",
        REGISTRY,
        "@modular-cli/cli@dev",
      ],
      { timeoutMs: 280_000 },
    ).finished;
    if (installation.code !== 0)
      throw new Error(
        `npm install falhou (${installation.code}):\n${this.safe(installation.stderr)}`,
      );
    this.installedBin = join(prefix, "bin", "modular-cli");
    this.home = await mkdtemp(join(tmpdir(), "modular-cli-home-"));
    this.env["MODULAR_CLI_HOME"] = this.home;
    // The installed CLI reads the registry the same way `npm` does for the user.
    this.env["npm_config_registry"] = REGISTRY;
  },
);

When(
  "executo a CLI instalada com {string}",
  { timeout: 300_000 },
  async function (this: CliWorld, line: string) {
    if (this.installedBin === undefined) throw new Error("Instale a CLI antes de executá-la.");
    const expanded = line.replaceAll("{cliHome}", this.cliHome);
    this.result = await this.start(this.installedBin, splitArguments(expanded)).finished;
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

/** Records the active version, so later steps can prove it did not change. */
When("registro a versão ativa da CLI", async function (this: CliWorld) {
  this.installedVersion = (
    await readFile(join(this.cliHome, "versions", "current"), "utf8")
  ).trim();
});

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

Then("a versão ativa da CLI continua sendo a registrada", async function (this: CliWorld) {
  const current = (await readFile(join(this.cliHome, "versions", "current"), "utf8")).trim();
  if (current !== this.installedVersion)
    throw new Error(`A versão ativa mudou de ${this.installedVersion} para ${current}.`);
});
