// REQ-GATE-14: requirement traceability, run through the real script over temporary repositories.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";

const roots: string[] = [];
after(() => roots.forEach((root) => rmSync(root, { recursive: true, force: true })));

type Config = {
  blocking?: { rule: string; prefix: string }[];
  baseline?: string[];
};

const run = (files: Record<string, string>, config: Config = {}) => {
  const root = mkdtempSync(join(tmpdir(), "trace-"));
  roots.push(root);
  const full = { blocking: [], baseline: [], ...config };
  const all = {
    "scripts/traceability.config.ts": `export const traceabilityConfig = ${JSON.stringify(full)};\n`,
    ...files,
  };
  for (const [path, content] of Object.entries(all)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  const result = spawnSync(
    process.execPath,
    [join(import.meta.dirname, "traceability.ts"), "--root", root, "--list"],
    { encoding: "utf8" },
  );
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
};

const spec = (...ids: string[]) =>
  ids.map((id) => `### Requirement: ${id} Title\nThe system SHALL.\n`).join("\n");

const SPEC = "openspec/specs/demo/spec.md";
const TEST = "app/core/packages/x/src/a.test.ts";

describe("REQ-GATE-14 requirement traceability", () => {
  test("grouped IDs give each requirement its own evidence; archived duplicates are ignored", () => {
    const { status, output } = run({
      [SPEC]: spec("REQ-DISC-03", "REQ-DISC-04", "REQ-DISC-05", "REQ-DISC-06", "REQ-DISC-07"),
      "openspec/changes/archive/2026-01-01-x/specs/demo/spec.md": spec("REQ-DISC-03"),
      [TEST]:
        'describe("REQ-DISC-03/04/05 discovery", () => {});\ntest.each([1])("REQ-DISC-06..07 %s", () => {});\n',
    });
    assert.equal(status, 0, output);
    for (const n of [3, 4, 5]) assert.match(output, new RegExp(`REQ-DISC-0${n}: ${TEST}:1`));
    assert.match(output, new RegExp(`REQ-DISC-07: ${TEST}:2`));
    assert.match(output, /5 active, 5 with evidence, 5 without Gherkin tag; 0 blocking/);
  });

  test("feature tags, suite titles and flow tables count; snippets and comments do not", () => {
    const flow = "app/core/packages/x/src/flows/a";
    const { output } = run({
      [SPEC]: spec("REQ-A-01", "REQ-A-02", "REQ-A-03", "REQ-A-04"),
      "app/core/acceptance/features/a.feature":
        '# language: pt\n@REQ-A-01\nFuncionalidade: a\n  Cenário: b\n    Dado um texto\n      """\n      @REQ-A-04\n      """\n',
      "app/core/acceptance/parity-fixtures/p.feature": "@REQ-A-04\nFeature: fixture\n",
      [TEST]:
        '// test("REQ-A-04 commented", () => {})\nconst snippet = \'test("REQ-A-04 quoted", f)\';\nit(`REQ-A-02 ${snippet}`, () => {});\n',
      [`${flow}/flow.test.ts`]: "export {};\n",
      [`${flow}/README.md`]:
        "| Requisito | Evidência |\n| :-- | :-- |\n| `REQ-A-03` | [t](./flow.test.ts) |\n",
    });
    assert.match(output, /REQ-A-01: app\/core\/acceptance\/features\/a.feature:2/);
    assert.match(output, /REQ-A-02: .*a\.test\.ts:3/);
    assert.match(output, /REQ-A-03: app\/core\/packages\/x\/src\/flows\/a\/README\.md:3/);
    assert.match(output, /traceability-missing-evidence: REQ-A-04/);
    assert.match(output, /4 active, 3 with evidence, 2 without Gherkin tag/);
  });

  test("unknown tags, duplicate definitions and stale links are located", () => {
    const { status, output } = run({
      [SPEC]: spec("REQ-A-01"),
      "openspec/specs/other/spec.md": spec("REQ-A-01"),
      "openspec/changes/next/specs/demo/spec.md": spec("REQ-A-02"),
      [TEST]: 'test("REQ-A-01 REQ-A-02 REQ-A-09", () => {});\n',
      "app/core/packages/x/src/flows/a/README.md": "| `REQ-A-01` | [gone](./gone.test.ts) |\n",
    });
    assert.equal(status, 0, "report mode never fails");
    assert.match(
      output,
      /duplicate-definition: REQ-A-01 \(openspec\/specs\/demo\/spec\.md:1, openspec\/specs\/other\/spec\.md:1\)/,
    );
    assert.match(output, /unknown-reference: REQ-A-09 \(.*a\.test\.ts:1\)/);
    assert.doesNotMatch(output, /unknown-reference: REQ-A-02/, "a pending change defines it");
    assert.match(
      output,
      /stale-link: app\/core\/packages\/x\/src\/flows\/a\/gone\.test\.ts \(.*README\.md:1\)/,
    );
  });

  test("an unknown ID in a flow table is reported even without a valid test link", () => {
    const { output } = run({
      [SPEC]: spec("REQ-A-01"),
      "app/core/packages/x/src/flows/a/README.md": "| `REQ-A-09` | [gone](./gone.test.ts) |\n",
    });
    assert.match(output, /unknown-reference: REQ-A-09 \(.*README\.md:1\)/);
    assert.match(output, /missing-evidence: REQ-A-01/);
  });

  test("only reviewed blocking rules fail, and only on new regressions", () => {
    const files = { [SPEC]: spec("REQ-A-01", "REQ-A-02", "REQ-B-01") };
    const blocking = [{ rule: "missing-evidence", prefix: "REQ-A-" }];
    const baseline = ["missing-evidence REQ-A-01"];

    const failing = run(files, { blocking, baseline });
    assert.equal(failing.status, 1);
    assert.match(failing.output, /error traceability-missing-evidence: REQ-A-02/);
    assert.match(failing.output, /warning traceability-missing-evidence: REQ-A-01/);
    assert.match(failing.output, /warning traceability-missing-evidence: REQ-B-01/);
    assert.match(failing.output, /1 blocking/);

    assert.equal(run(files, { baseline }).status, 0);
  });

  test("a stale link is scoped by the table that holds it, not by its missing target", () => {
    const readme = "app/core/packages/x/src/flows/a/README.md";
    const target = "app/core/acceptance/features/gone.feature";
    const files = {
      [SPEC]: spec("REQ-A-01"),
      [TEST]: 'test("REQ-A-01", () => {});\n',
      [readme]: "| `REQ-A-01` | [gone](../../../../../acceptance/features/gone.feature) |\n",
    };
    const blocking = [{ rule: "stale-link", prefix: "app/core/packages/x/" }];

    const failing = run(files, { blocking });
    assert.equal(failing.status, 1, failing.output);
    assert.ok(failing.output.includes(`error traceability-stale-link: ${target} (${readme}:1)`));

    assert.equal(run(files, { blocking, baseline: [`stale-link ${target}`] }).status, 0);
  });
});
