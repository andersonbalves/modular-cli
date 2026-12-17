// Runs the replay tool as a child process over fixtures or altered copies of them.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { After, Given, Then, When } from "@cucumber/cucumber";

const replayDir = join(import.meta.dirname, "../replay");
const fixturePath = (name: string) => join(replayDir, "fixtures", `${name}.json`);

interface ReplayWorld {
  altered?: string;
  directory?: string;
  status?: number | null;
  stdout?: string;
  report?: { status: string; path?: string };
}

const alter = (world: ReplayWorld, name: string, change: (fixture: any) => void): void => {
  const fixture = JSON.parse(readFileSync(fixturePath(name), "utf8"));
  change(fixture);
  world.directory = mkdtempSync(join(tmpdir(), "replay-"));
  world.altered = join(world.directory, "fixture.json");
  writeFileSync(world.altered, JSON.stringify(fixture));
};

const run = (world: ReplayWorld, path: string): void => {
  const result = spawnSync(process.execPath, [join(replayDir, "run.ts"), path], {
    encoding: "utf8",
  });
  world.status = result.status;
  world.stdout = result.stdout + result.stderr;
  world.report = JSON.parse(result.stdout);
};

Given(
  "uma cópia do fixture {string} em que o npm instala outra versão",
  function (this: ReplayWorld, name: string) {
    alter(this, name, (fixture) => {
      fixture.effects[4].input.specs = ["@community/demo@2.0.0"];
    });
  },
);

Given(
  "uma cópia do fixture {string} com um token sintético",
  function (this: ReplayWorld, name: string) {
    alter(this, name, (fixture) => {
      fixture.request.token = "synthetic-token-value";
    });
  },
);

When("executo o replay do fixture {string}", function (this: ReplayWorld, name: string) {
  run(this, fixturePath(name));
});

When("executo o replay do fixture alterado", function (this: ReplayWorld) {
  run(this, this.altered!);
});

Then(
  "o replay termina com código {int} e status {string}",
  function (this: ReplayWorld, code: number, status: string) {
    assert.equal(this.status, code, this.stdout);
    assert.equal(this.report?.status, status);
  },
);

Then("o caminho informado é {string}", function (this: ReplayWorld, path: string) {
  assert.equal(this.report?.path, path);
});

Then("a saída não contém {string}", function (this: ReplayWorld, text: string) {
  assert.ok(!this.stdout!.includes(text));
});

After(function (this: ReplayWorld) {
  if (this.directory !== undefined) rmSync(this.directory, { recursive: true, force: true });
});
