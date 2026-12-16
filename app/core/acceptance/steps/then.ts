import { Then } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import type { CliWorld } from "./support/world.ts";

Then("o código de saída é {int}", function (this: CliWorld, code: number) {
  assert.equal(
    this.last.code,
    code,
    `stdout:\n${this.safe(this.last.stdout)}\nstderr:\n${this.safe(this.last.stderr)}`,
  );
});

Then("o stdout contém {string}", function (this: CliWorld, text: string) {
  assert.ok(
    this.last.stdout.includes(text),
    `stdout não contém "${text}":\n${this.safe(this.last.stdout)}`,
  );
});

Then("o stdout não contém {string}", function (this: CliWorld, text: string) {
  assert.ok(
    !this.last.stdout.includes(text),
    `stdout contém "${text}":\n${this.safe(this.last.stdout)}`,
  );
});

Then("o stderr contém {string}", function (this: CliWorld, text: string) {
  assert.ok(
    this.last.stderr.includes(text),
    `stderr não contém "${text}":\n${this.safe(this.last.stderr)}`,
  );
});

Then("o stderr não contém {string}", function (this: CliWorld, text: string) {
  assert.ok(
    !this.last.stderr.includes(text),
    `stderr contém "${text}":\n${this.safe(this.last.stderr)}`,
  );
});

Then("os tokens armazenados não aparecem na saída", async function (this: CliWorld) {
  const tokens = JSON.parse(await readFile(join(this.cliHome, "auth", "tokens.json"), "utf8")) as {
    accessToken: string;
    refreshToken: string;
  };
  for (const token of [tokens.accessToken, tokens.refreshToken]) {
    assert.ok(token.length > 0);
    assert.ok(!this.last.stdout.includes(token));
    assert.ok(!this.last.stderr.includes(token));
  }
});

Then("o arquivo de tokens tem permissão 0600", async function (this: CliWorld) {
  assert.equal((await stat(join(this.cliHome, "auth", "tokens.json"))).mode & 0o777, 0o600);
});

Then("o token de acesso armazenado não está expirado", async function (this: CliWorld) {
  const tokens = JSON.parse(await readFile(join(this.cliHome, "auth", "tokens.json"), "utf8")) as {
    expiresAt: number;
  };
  assert.ok(tokens.expiresAt > Date.now());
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

Then("o stdout está vazio", function (this: CliWorld) {
  assert.equal(this.last.stdout, "");
});

Then("o stderr está vazio", function (this: CliWorld) {
  assert.equal(this.last.stderr, "");
});

const jsonOf = (world: CliWorld): unknown => {
  const text = world.last.stdout;
  assert.ok(text.trim().length > 0, "o stdout está vazio");
  assert.equal(text.trim().split("\n").length, 1, `o stdout não é uma única linha JSON:\n${text}`);
  return JSON.parse(text);
};

const at = (value: unknown, path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (current, key) => (current as Record<string, unknown> | undefined)?.[key],
      value,
    );

Then("o stdout é um único documento JSON", function (this: CliWorld) {
  jsonOf(this);
});

Then(
  "o JSON tem {string} igual a {string}",
  function (this: CliWorld, path: string, expected: string) {
    assert.deepEqual(at(jsonOf(this), path), JSON.parse(expected));
  },
);

Then("o JSON não tem {string}", function (this: CliWorld, path: string) {
  assert.equal(at(jsonOf(this), path), undefined);
});

Then("o stdout serializado não contém {string}", function (this: CliWorld, text: string) {
  assert.ok(!JSON.stringify(jsonOf(this)).includes(text));
});

Then(
  "o arquivo {string} do diretório da CLI existe",
  async function (this: CliWorld, relative: string) {
    await stat(join(this.cliHome, relative));
  },
);

Then(
  "o arquivo {string} do diretório da CLI não existe",
  async function (this: CliWorld, relative: string) {
    await assert.rejects(stat(join(this.cliHome, relative)));
  },
);

Then(
  "o arquivo {string} do diretório da CLI é um JSON válido",
  async function (this: CliWorld, relative: string) {
    JSON.parse(await readFile(join(this.cliHome, relative), "utf8"));
  },
);

Then(
  "o arquivo {string} do diretório da CLI contém {string}",
  async function (this: CliWorld, relative: string, text: string) {
    const content = await readFile(join(this.cliHome, relative), "utf8");
    assert.ok(content.includes(text), `${relative} não contém "${text}"`);
  },
);

Then(
  "o arquivo {string} do diretório da CLI não contém {string}",
  async function (this: CliWorld, relative: string, text: string) {
    const content = await readFile(join(this.cliHome, relative), "utf8");
    assert.ok(!content.includes(text), `${relative} contém "${text}"`);
  },
);

Then(
  "o diretório {string} da CLI não tem arquivos temporários",
  async function (this: CliWorld, relative: string) {
    const names = await readdir(join(this.cliHome, relative));
    assert.deepEqual(
      names.filter((name) => name.startsWith(".tmp-")),
      [],
    );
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

Then("não há geração de addons em preparação", async function (this: CliWorld) {
  const generations = await readdir(join(this.cliHome, "addons", "generations"));
  assert.deepEqual(
    generations.filter((name) => name.endsWith(".tmp")),
    [],
  );
});
