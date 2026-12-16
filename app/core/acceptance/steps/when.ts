import { When } from "@cucumber/cucumber";
import { splitArguments } from "./support/harness.ts";
import type { CliWorld } from "./support/world.ts";

When("executo {string}", { timeout: 140_000 }, async function (this: CliWorld, line: string) {
  const withHome = this.home ? line.replaceAll("{cliHome}", this.home) : line;
  const expanded = this.thirdPartyUrl
    ? withHome.replaceAll("{terceiros}", this.thirdPartyUrl)
    : withHome;
  this.result = await this.startCli(splitArguments(expanded)).finished;
});

When("executo {string} sem argumentos", async function (this: CliWorld, _ignored: string) {
  this.result = await this.startCli([]).finished;
});

When(
  "executo {string} e envio SIGINT quando o stderr contiver {string}",
  { timeout: 30_000 },
  async function (this: CliWorld, line: string, text: string) {
    const running = this.startCli(splitArguments(line));
    await running.stderrContains(text);
    running.child.kill("SIGINT");
    this.result = await running.finished;
  },
);

When(
  "executo {string} e envio SIGINT duas vezes quando o stderr contiver {string}",
  { timeout: 30_000 },
  async function (this: CliWorld, line: string, text: string) {
    const running = this.startCli(splitArguments(line));
    await running.stderrContains(text);
    running.child.kill("SIGINT");
    await new Promise((resolve) => setTimeout(resolve, 300));
    running.child.kill("SIGINT");
    this.result = await running.finished;
  },
);

When(
  "executo {string} concorrentemente duas vezes",
  { timeout: 60_000 },
  async function (this: CliWorld, line: string) {
    const expanded = this.home ? line.replaceAll("{cliHome}", this.home) : line;
    const args = splitArguments(expanded);
    const first = this.startCli(args);
    const second = this.startCli(args);
    this.concurrentResults = await Promise.all([first.finished, second.finished]);
    this.result = this.concurrentResults[0];
  },
);
