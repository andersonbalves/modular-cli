import { When } from "@cucumber/cucumber";
import { splitArguments, startCli } from "./support/harness.ts";
import type { CliWorld } from "./support/world.ts";

When("executo {string}", { timeout: 140_000 }, async function (this: CliWorld, line: string) {
  const withHome = this.home ? line.replaceAll("{cliHome}", this.home) : line;
  const expanded = this.thirdPartyUrl
    ? withHome.replaceAll("{terceiros}", this.thirdPartyUrl)
    : withHome;
  this.running = startCli(splitArguments(expanded), this.env);
  this.result = await this.running.finished;
});

When("executo {string} sem argumentos", async function (this: CliWorld, _ignored: string) {
  this.running = startCli([], this.env);
  this.result = await this.running.finished;
});

When(
  "executo {string} e envio SIGINT quando o stderr contiver {string}",
  { timeout: 30_000 },
  async function (this: CliWorld, line: string, text: string) {
    this.running = startCli(splitArguments(line), this.env);
    await this.running.stderrContains(text);
    this.running.child.kill("SIGINT");
    this.result = await this.running.finished;
  },
);

When(
  "executo {string} e envio SIGINT duas vezes quando o stderr contiver {string}",
  { timeout: 30_000 },
  async function (this: CliWorld, line: string, text: string) {
    this.running = startCli(splitArguments(line), this.env);
    await this.running.stderrContains(text);
    this.running.child.kill("SIGINT");
    await new Promise((resolve) => setTimeout(resolve, 300));
    this.running.child.kill("SIGINT");
    this.result = await this.running.finished;
  },
);

When(
  "executo {string} concorrentemente duas vezes",
  { timeout: 60_000 },
  async function (this: CliWorld, line: string) {
    const expanded = this.home ? line.replaceAll("{cliHome}", this.home) : line;
    const args = splitArguments(expanded);
    const first = startCli(args, this.env);
    const second = startCli(args, this.env);
    this.concurrentResults = await Promise.all([first.finished, second.finished]);
    this.result = this.concurrentResults[0];
  },
);
