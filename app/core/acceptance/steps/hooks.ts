import { After, AfterAll, BeforeAll, setParallelCanAssign } from "@cucumber/cucumber";
import { acquireTemplateHome, releaseTemplateHome } from "./support/harness.ts";
import { canRunAlongside } from "./support/serial.ts";
import type { CliWorld } from "./support/world.ts";

setParallelCanAssign(canRunAlongside);

BeforeAll({ timeout: 300_000 }, async () => {
  await acquireTemplateHome();
});

After(async function (this: CliWorld) {
  await this.dispose();
  // Evidence for the parity report: see bench/adapters/cucumber-messages.ts.
  this.attach(JSON.stringify(await this.exits()), "application/vnd.modular-cli.exits+json");
});

AfterAll(async () => {
  await releaseTemplateHome();
});
