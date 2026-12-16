/**
 * Requirement traceability report (REQ-GATE-14).
 *
 *   node scripts/traceability.ts [--root <dir>] [--list] [--write <file>]
 *
 * Links the active requirement IDs of `openspec/specs` with suite and test titles, Gherkin feature
 * tags and flow traceability tables. Archived changes, comments, quoted snippets and fixtures are
 * not evidence. Only the reviewed rules of `traceability.config.ts` fail, and only on findings that
 * are not in its baseline. Tooling script of the whole repository: it parses with the `oxc-parser`
 * installed by `app/core`.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, normalize, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type Rule = "duplicate-definition" | "unknown-reference" | "stale-link" | "missing-evidence";

export interface TraceabilityConfig {
  /** Reviewed rules that fail the run, limited to IDs or paths starting with `prefix`. */
  readonly blocking: readonly { readonly rule: Rule; readonly prefix: string }[];
  /** Reviewed legacy findings, as `"<rule> <id or path>"`. */
  readonly baseline: readonly string[];
}

/** A `mention` is a table row without a valid test link: its ID is checked but proves nothing. */
type Kind = "test" | "feature" | "flow" | "mention";
type Reference = { readonly id: string; readonly kind: Kind; readonly at: string };
type Finding = { readonly rule: Rule; readonly subject: string; readonly at?: string };

const { parseSync } = createRequire(join(import.meta.dirname, "../app/core/package.json"))(
  "oxc-parser",
) as { parseSync: (file: string, source: string) => { program: unknown } };

const ID_GROUP = /REQ-([A-Z]+)-(\d+)((?:\/\d+)+|\.\.\d+)?/g;

/** `REQ-X-03/04` and `REQ-X-03..05` name one requirement per number. */
export const expandIds = (text: string): string[] =>
  [...text.matchAll(ID_GROUP)].flatMap(([, area, first, rest]) => {
    const id = (number: number) => `REQ-${area}-${String(number).padStart(first!.length, "0")}`;
    const start = Number(first);
    if (rest?.startsWith("..")) {
      const end = Number(rest.slice(2));
      return Array.from({ length: Math.max(end - start + 1, 1) }, (_, i) => id(start + i));
    }
    return [start, ...(rest?.slice(1).split("/").map(Number) ?? [])].map(id);
  });

const SKIPPED = new Set([
  "node_modules",
  "dist",
  "coverage",
  "target",
  "fixtures",
  "parity-fixtures",
  ".scratch",
]);

const findFiles = (root: string, dir: string): string[] =>
  !existsSync(join(root, dir))
    ? []
    : readdirSync(join(root, dir), { withFileTypes: true })
        .flatMap((entry) => {
          if (SKIPPED.has(entry.name)) return [];
          const path = `${dir}/${entry.name}`;
          return entry.isDirectory() ? findFiles(root, path) : [path];
        })
        .sort();

const lines = (root: string, file: string): string[] =>
  readFileSync(join(root, file), "utf8").split("\n");

const definitionsIn = (root: string, files: string[]): { id: string; at: string }[] =>
  files
    .filter((file) => file.endsWith("/spec.md"))
    .flatMap((file) =>
      lines(root, file).flatMap((line, index) => {
        const id = /^### Requirement: (REQ-[A-Z]+-\d+)/.exec(line)?.[1];
        return id === undefined ? [] : [{ id, at: `${file}:${index + 1}` }];
      }),
    );

const RUNNER = new Set(["describe", "test", "it"]);

/** `test`, `test.each(...)`, `describe.skip`: the identifier the call chain starts from. */
const rootName = (node: any): string | undefined =>
  node?.type === "Identifier"
    ? node.name
    : node?.type === "MemberExpression"
      ? rootName(node.object)
      : node?.type === "CallExpression"
        ? rootName(node.callee)
        : node?.type === "TaggedTemplateExpression"
          ? rootName(node.tag)
          : undefined;

const titleOf = (node: any): string | undefined =>
  node?.type === "Literal" && typeof node.value === "string"
    ? node.value
    : node?.type === "TemplateLiteral"
      ? node.quasis.map((quasi: any) => quasi.value.raw).join(" ")
      : undefined;

const titles = (node: unknown): { text: string; start: number }[] => {
  if (Array.isArray(node)) return node.flatMap(titles);
  if (node === null || typeof node !== "object") return [];
  const record = node as any;
  const title =
    record.type === "CallExpression" && RUNNER.has(rootName(record.callee) ?? "")
      ? titleOf(record.arguments[0])
      : undefined;
  return [
    ...(title === undefined ? [] : [{ text: title, start: record.start as number }]),
    ...Object.values(record).flatMap(titles),
  ];
};

const testReferences = (root: string, file: string): Reference[] => {
  const source = readFileSync(join(root, file), "utf8");
  return titles(parseSync(file, source).program).flatMap(({ text, start }) => {
    const at = `${file}:${source.slice(0, start).split("\n").length}`;
    return expandIds(text).map((id): Reference => ({ id, kind: "test", at }));
  });
};

const featureReferences = (root: string, file: string): Reference[] => {
  let docString = false;
  return lines(root, file).flatMap((line, index): Reference[] => {
    const text = line.trim();
    if (text.startsWith('"""') || text.startsWith("```")) docString = !docString;
    if (docString || !text.startsWith("@")) return [];
    return expandIds(text).map((id) => ({ id, kind: "feature", at: `${file}:${index + 1}` }));
  });
};

const LINK = /\[[^\]]*\]\(([^)\s]+)\)/g;
const TEST_TARGET = /(?:\.test\.(?:tsx?|mjs)|\.feature)$/;

/** Table rows of a README: their links must resolve, and a linked test makes the row evidence. */
const flowRows = (root: string, file: string): { refs: Reference[]; stale: Finding[] } => {
  const refs: Reference[] = [];
  const stale: Finding[] = [];
  lines(root, file).forEach((line, index) => {
    if (!line.startsWith("|")) return;
    const ids = expandIds(line);
    if (ids.length === 0) return;
    const at = `${file}:${index + 1}`;
    const targets = [...line.matchAll(LINK)]
      .map((match) => match[1]!.split("#")[0]!)
      .filter((target) => target !== "" && !/^[a-z][a-z0-9+.-]*:/i.test(target))
      .map((target) => normalize(join(dirname(file), target)));
    for (const target of targets) {
      if (!existsSync(join(root, target))) stale.push({ rule: "stale-link", subject: target, at });
    }
    const proven = targets.some((t) => TEST_TARGET.test(t) && existsSync(join(root, t)));
    refs.push(...ids.map((id): Reference => ({ id, kind: proven ? "flow" : "mention", at })));
  });
  return { refs, stale };
};

export const trace = (root: string) => {
  const active = definitionsIn(root, findFiles(root, "openspec/specs"));
  const planned = new Set(
    definitionsIn(
      root,
      findFiles(root, "openspec/changes").filter(
        (file) => !file.startsWith("openspec/changes/archive/"),
      ),
    ).map((definition) => definition.id),
  );

  const files = [
    ...findFiles(root, "app"),
    ...findFiles(root, "scripts"),
    ...findFiles(root, "server"),
  ];
  const flows = files
    .filter((file) => file.endsWith("/README.md"))
    .map((file) => flowRows(root, file));
  const references: Reference[] = [
    ...files
      .filter((file) => /\.test\.(?:tsx?|mjs)$/.test(file))
      .flatMap((file) => testReferences(root, file)),
    ...files
      .filter((file) => file.endsWith(".feature"))
      .flatMap((file) => featureReferences(root, file)),
    ...flows.flatMap((flow) => flow.refs),
  ];

  const definedAt = new Map<string, string[]>();
  for (const { id, at } of active) definedAt.set(id, [...(definedAt.get(id) ?? []), at]);
  const evidence = new Map<string, Reference[]>([...definedAt.keys()].sort().map((id) => [id, []]));
  const unknown = new Map<string, string>();
  for (const reference of references) {
    const known = evidence.get(reference.id);
    if (known !== undefined) {
      if (reference.kind !== "mention") known.push(reference);
    } else if (!planned.has(reference.id))
      unknown.set(`${reference.id} ${reference.at}`, reference.id);
  }

  const findings: Finding[] = [
    ...[...definedAt]
      .filter(([, at]) => at.length > 1)
      .map(([id, at]): Finding => ({
        rule: "duplicate-definition",
        subject: id,
        at: at.join(", "),
      })),
    ...[...unknown].map(([key, id]): Finding => ({
      rule: "unknown-reference",
      subject: id,
      at: key.slice(id.length + 1),
    })),
    ...flows.flatMap((flow) => flow.stale),
    ...[...evidence]
      .filter(([, refs]) => refs.length === 0)
      .map(([id]): Finding => ({ rule: "missing-evidence", subject: id })),
  ];
  return { evidence, findings };
};

/** A stale link belongs to the table that holds it: its target may live outside the scope. */
const scopeOf = (finding: Finding): string =>
  finding.rule === "stale-link" ? (finding.at ?? finding.subject) : finding.subject;

export const isBlocking = (config: TraceabilityConfig, finding: Finding): boolean =>
  !config.baseline.includes(`${finding.rule} ${finding.subject}`) &&
  config.blocking.some(
    ({ rule, prefix }) => rule === finding.rule && scopeOf(finding).startsWith(prefix),
  );

const option = (name: string): string | undefined => {
  const flag = process.argv.indexOf(name);
  return flag >= 0 ? process.argv[flag + 1] : undefined;
};

const reportOf = (evidence: Map<string, Reference[]>, findings: Finding[], summary: string) => {
  const cell = (refs: Reference[], kind: Kind) => {
    const found = [...new Set(refs.filter((r) => r.kind === kind).map((r) => r.at.split(":")[0]!))];
    return found.length === 0 ? "—" : String(found.length);
  };
  return [
    "# Rastreabilidade de requisitos",
    "",
    "Retrato gerado por `node scripts/traceability.ts --write docs/RASTREABILIDADE.md` (REQ-GATE-14).",
    "Os números contam arquivos com evidência; `--list` mostra cada local. A falta de tag Gherkin não é falta de evidência.",
    "",
    summary,
    "",
    "| Requisito | Testes | Gherkin | Tabelas de fluxo |",
    "| :--- | :---: | :---: | :---: |",
    ...[...evidence].map(
      ([id, refs]) =>
        `| \`${id}\` | ${cell(refs, "test")} | ${cell(refs, "feature")} | ${cell(refs, "flow")} |`,
    ),
    "",
    "## Achados",
    "",
    ...(findings.length === 0
      ? ["Nenhum."]
      : findings.map(
          (f) => `- \`${f.rule}\` ${f.subject}${f.at === undefined ? "" : ` (${f.at})`}`,
        )),
    "",
  ].join("\n");
};

const main = async (): Promise<number> => {
  const root = resolve(option("--root") ?? join(import.meta.dirname, ".."));
  const { traceabilityConfig } = (await import(
    pathToFileURL(join(root, "scripts/traceability.config.ts")).href
  )) as { traceabilityConfig: TraceabilityConfig };
  const { evidence, findings } = trace(root);

  if (process.argv.includes("--list")) {
    for (const [id, refs] of evidence) {
      console.log(`${id}: ${[...new Set(refs.map((r) => r.at))].join(", ")}`);
    }
  }
  let blocking = 0;
  for (const finding of findings) {
    const fails = isBlocking(traceabilityConfig, finding);
    if (fails) blocking += 1;
    const at = finding.at === undefined ? "" : ` (${finding.at})`;
    console.log(
      `${fails ? "error" : "warning"} traceability-${finding.rule}: ${finding.subject}${at}`,
    );
  }
  const proven = [...evidence.values()].filter((refs) => refs.length > 0).length;
  const untagged = [...evidence.values()].filter(
    (refs) => refs.length > 0 && !refs.some((r) => r.kind === "feature"),
  ).length;
  const summary = `${evidence.size} active, ${proven} with evidence, ${untagged} without Gherkin tag`;
  const output = option("--write");
  if (output !== undefined)
    writeFileSync(resolve(root, output), reportOf(evidence, findings, summary));
  console.log(`traceability: ${summary}; ${blocking} blocking`);
  return blocking === 0 ? 0 : 1;
};

if (import.meta.main) process.exitCode = await main();
