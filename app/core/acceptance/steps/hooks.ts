import { After, AfterAll, BeforeAll } from "@cucumber/cucumber";
import { buildTemplateHome, disposeTemplateHome } from "./support/harness.ts";
import type { CliWorld } from "./support/world.ts";

BeforeAll({ timeout: 300_000 }, async () => {
  await buildTemplateHome();
});

After(async function (this: CliWorld) {
  await this.dispose();
});

AfterAll(async () => {
  await disposeTemplateHome();
});
