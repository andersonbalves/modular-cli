import { Then } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import type { CliWorld } from "./support/world.ts";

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
