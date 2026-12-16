import { Given } from "@cucumber/cucumber";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { CliWorld } from "./support/world.ts";

const CACHE = "addons/manifest-cache.json";

const editCache = async (world: CliWorld, edit: (text: string) => string): Promise<void> => {
  const file = join(world.cliHome, CACHE);
  await writeFile(file, edit(await readFile(file, "utf8")));
};

Given("o cache de manifestos já foi construído", async function (this: CliWorld) {
  const first = await this.startCli(["--version"]).finished;
  if (first.code !== 0) throw new Error(`a primeira execução falhou:\n${this.safe(first.stderr)}`);
});

Given(
  "o cache de manifestos anuncia {string} no lugar de {string}",
  async function (this: CliWorld, announced: string, real: string) {
    await editCache(this, (text) => {
      const [fromLeaf, fromGroup] = [real.split(" ").at(-1)!, announced.split(" ").at(-1)!];
      return text.replaceAll(`"${fromLeaf}"`, `"${fromGroup}"`);
    });
  },
);

Given("o cache de manifestos foi gravado por outra versão da CLI", async function (this: CliWorld) {
  await editCache(this, (text) => text.replace(/"cliVersion": ?"[^"]*"/, '"cliVersion":"0.0.1"'));
});
