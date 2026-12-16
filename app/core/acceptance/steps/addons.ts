import { Given, Then } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type { CliWorld } from "./support/world.ts";

Given(
  "o marcador de script {string} apontando para {string} no diretório da CLI",
  function (this: CliWorld, envName: string, relative: string) {
    this.env[envName] = join(this.cliHome, relative);
  },
);

Then("não há geração de addons em preparação", async function (this: CliWorld) {
  const generations = await readdir(join(this.cliHome, "addons", "generations"));
  assert.deepEqual(
    generations.filter((name) => name.endsWith(".tmp")),
    [],
  );
});
