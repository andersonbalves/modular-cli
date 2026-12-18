import { When, Then } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createServer } from "node:http";
import { ENTRY, REGISTRY, splitArguments } from "./support/harness.ts";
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

/** Watch mode: waits for the first run to finish, rewrites a CLI home file, waits for the new run, then Ctrl+C. */
When(
  "executo {string}, reescrevo {string} com {string} quando o stderr contiver {string} e envio SIGINT quando o stderr contiver {string}",
  { timeout: 30_000 },
  async function (
    this: CliWorld,
    line: string,
    relative: string,
    content: string,
    ready: string,
    done: string,
  ) {
    const running = this.startCli(splitArguments(line));
    await running.stderrContains(ready);
    await writeFile(join(this.cliHome, relative), content);
    await running.stderrContains(done);
    // The new run ends by itself right after its output; Ctrl+C while the supervisor waits leaves it (REQ-WATCH-06).
    await new Promise((resolve) => setTimeout(resolve, 1000));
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

/**
 * A registry that answers the metadata from Verdaccio and never delivers the tarball, so the
 * SIGINT arrives while npm is downloading into the new generation.
 */
When(
  "executo {string} e envio SIGINT durante o download",
  { timeout: 60_000 },
  async function (this: CliWorld, line: string) {
    const download = Promise.withResolvers<void>();
    const server = createServer((request, response) => {
      if (request.url?.endsWith(".tgz")) return download.resolve();
      const local = `http://${request.headers.host}/`;
      void fetch(new URL(request.url?.slice(1) ?? "", REGISTRY))
        .then(async (upstream) => {
          const body = (await upstream.text()).replaceAll(REGISTRY, local);
          response.writeHead(upstream.status, { "content-type": "application/json" }).end(body);
        })
        .catch(() => response.writeHead(502).end());
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    // Closed by the scenario teardown together with its connections.
    this.thirdParty = server;
    const registry = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
    // An empty cache: otherwise npm serves the tarball from disk and never downloads it.
    this.env["npm_config_cache"] = join(this.cliHome, ".npm-cache");

    const running = this.start(process.execPath, [
      ENTRY,
      ...splitArguments(line),
      "--registry",
      registry,
    ]);
    const exitedEarly = running.finished.then((result) => {
      throw new Error(
        `a CLI encerrou antes do download:\n${this.safe(result.stderr)}\n${this.safe(result.stdout)}`,
      );
    });
    await Promise.race([download.promise, exitedEarly]);
    exitedEarly.catch(() => undefined);
    running.child.kill("SIGINT");
    this.result = await running.finished;
  },
);

Then("o código de saída é {int}", function (this: CliWorld, code: number) {
  assert.equal(
    this.last.code,
    code,
    `stdout:\n${this.safe(this.last.stdout)}\nstderr:\n${this.safe(this.last.stderr)}`,
  );
});

Then(
  "ambas as execuções concorrentes têm código {int} e contêm {string}",
  function (this: CliWorld, code: number, text: string) {
    assert.equal(this.concurrentResults.length, 2);
    for (const result of this.concurrentResults) {
      assert.equal(result.code, code, this.safe(result.stderr || result.stdout));
      assert.ok(result.stdout.includes(text), this.safe(result.stdout));
    }
  },
);

Then(
  "uma execução concorrente termina com código {int} e a outra com código {int} e erro {string}",
  function (this: CliWorld, okCode: number, errCode: number, errorCode: string) {
    assert.equal(this.concurrentResults.length, 2, "esperava 2 resultados concorrentes");
    const winner = this.concurrentResults.find((r) => r.code === okCode);
    const loser = this.concurrentResults.find((r) => r.code === errCode);
    assert.ok(
      winner !== undefined && loser !== undefined,
      `códigos recebidos: ${this.concurrentResults.map((r) => r.code).join(", ")}`,
    );
    const parsed = JSON.parse(loser.stdout) as { error?: { code?: string } };
    assert.equal(parsed.error?.code, errorCode);
  },
);
