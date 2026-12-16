/**
 * Test evidence inventory (REQ-GATE-13).
 *
 *   node scripts/evidence.ts [--root <dir>] [--list]
 *
 * Classifies every product source file as twin, grouped, exempt or missing, using the reviewed
 * mappings of `evidence.config.ts`. Findings fail the run only inside an enforced scope; elsewhere
 * they are advisory. A grouped mapping counts only when its test really imports the file.
 * Identical in every project. Tooling script (imperative shell): not product code.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseSync } from "oxc-parser";

export interface EvidenceGroup {
  /** Test file that exercises the covered files, relative to the project root. */
  readonly test: string;
  readonly reason: string;
  readonly covers: readonly string[];
}

export interface EvidenceConfig {
  /** Path prefixes where a finding fails the run; `[]` is report mode. */
  readonly enforced: readonly string[];
  readonly groups: readonly EvidenceGroup[];
  /** Path → reason, for files that legitimately need no test (fixture, generated, entry point). */
  readonly exempt: Readonly<Record<string, string>>;
  /** Reviewed legacy debt: missing evidence that stays advisory even in an enforced scope. */
  readonly baseline: readonly string[];
}

export interface FileFacts {
  readonly behavior: boolean;
  /** Only `export ... from` and imports. */
  readonly barrel: boolean;
  readonly twin?: string;
  readonly group?: EvidenceGroup;
  readonly exemption?: string;
}

export type Classification =
  | { readonly kind: "twin"; readonly detail: string }
  | { readonly kind: "grouped"; readonly detail: string }
  | { readonly kind: "exempt"; readonly detail: string }
  | { readonly kind: "missing" };

export const classify = (facts: FileFacts): Classification => {
  if (facts.twin !== undefined) return { kind: "twin", detail: facts.twin };
  if (facts.group !== undefined) {
    return { kind: "grouped", detail: `${facts.group.reason}: ${facts.group.test}` };
  }
  if (facts.exemption !== undefined) return { kind: "exempt", detail: facts.exemption };
  if (facts.behavior) return { kind: "missing" };
  return {
    kind: "exempt",
    detail: facts.barrel
      ? "re-export barrel, no runtime behavior"
      : "declarations only, no runtime behavior",
  };
};

const BEHAVIOR = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
  "ClassDeclaration",
  "ClassExpression",
  "CallExpression",
  "NewExpression",
]);

const hasBehavior = (node: unknown): boolean => {
  if (Array.isArray(node)) return node.some(hasBehavior);
  if (node === null || typeof node !== "object") return false;
  const record = node as Record<string, unknown>;
  if (record["declare"] === true) return false;
  if (typeof record["type"] === "string" && BEHAVIOR.has(record["type"])) return true;
  return Object.values(record).some(hasBehavior);
};

const isBarrel = (body: readonly { type: string; source?: unknown }[]): boolean =>
  body.every(
    (node) =>
      node.type === "ImportDeclaration" ||
      node.type === "ExportAllDeclaration" ||
      (node.type === "ExportNamedDeclaration" && node.source != null),
  );

/** Specifiers of every value import, re-export and dynamic import; type-only edges are left out. */
const valueSpecifiers = (file: string, source: string): string[] => {
  const { module } = parseSync(file, source);
  return [
    ...module.staticImports
      .filter((entry) => entry.entries.length === 0 || entry.entries.some((item) => !item.isType))
      .map((entry) => entry.moduleRequest.value),
    ...module.staticExports
      .flatMap((entry) => entry.entries)
      .flatMap((item) =>
        item.moduleRequest !== null && !item.isType ? [item.moduleRequest.value] : [],
      ),
    ...module.dynamicImports.flatMap((entry) => {
      const text = source.slice(entry.moduleRequest.start, entry.moduleRequest.end);
      const literal = /^(["'`])([^"'`$]*)\1$/.exec(text);
      return literal === null ? [] : [literal[2]!];
    }),
  ];
};

const findFiles = (root: string, dir: string): string[] =>
  !existsSync(join(root, dir))
    ? []
    : readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
        if (entry.name === "node_modules" || entry.name === "dist") return [];
        const path = `${dir}/${entry.name}`;
        return entry.isDirectory() ? findFiles(root, path) : [path];
      });

const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();

/** Workspace package name → directory, so tests may import a sibling by name. */
const workspaceOf = (root: string): Map<string, string> =>
  new Map(
    findFiles(root, "packages")
      .filter((path) => path.endsWith("/package.json"))
      .flatMap((path): [string, string][] => {
        const { name } = JSON.parse(readFileSync(join(root, path), "utf8")) as { name?: string };
        return name === undefined ? [] : [[name, dirname(path)]];
      }),
  );

const resolveSpecifier = (
  root: string,
  workspace: Map<string, string>,
  from: string,
  specifier: string,
): string | undefined => {
  let base: string;
  if (specifier.startsWith(".")) base = normalize(join(dirname(from), specifier));
  else {
    const segments = specifier.split("/");
    const length = specifier.startsWith("@") ? 2 : 1;
    const dir = workspace.get(segments.slice(0, length).join("/"));
    if (dir === undefined) return undefined;
    const subpath = segments.slice(length).join("/");
    base = `${dir}/src/${subpath === "" ? "index" : subpath}`;
  }
  return [
    base,
    base.replace(/\.(m?)js(x?)$/, ".$1ts$2"),
    base.replace(/\.jsx?$/, ".tsx"),
    `${base}.ts`,
    `${base}.tsx`,
    `${base}/index.ts`,
  ].find((candidate) => isFile(join(root, candidate)));
};

const reachableFrom = (
  root: string,
  workspace: Map<string, string>,
  entry: string,
): Set<string> => {
  const seen = new Set([entry]);
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (!/\.(m?)tsx?$/.test(file)) continue;
    for (const specifier of valueSpecifiers(file, readFileSync(join(root, file), "utf8"))) {
      const target = resolveSpecifier(root, workspace, file, specifier);
      if (target !== undefined && !seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
    }
  }
  return seen;
};

const TEST_FILE = /\.test\.tsx?$/;
const SOURCE_FILE = /^packages\/(?:.*\/)?src\/.*\.tsx?$/;

const twinOf = (root: string, file: string): string | undefined => {
  const stem = file.replace(/\.tsx?$/, "");
  return [`${stem}.test.ts`, `${stem}.test.tsx`].find((path) => isFile(join(root, path)));
};

type Entry = { readonly file: string } & Classification;
type Finding = { readonly code: string; readonly path: string; readonly message: string };

export const inventory = (
  root: string,
  config: EvidenceConfig,
): { entries: Entry[]; findings: Finding[] } => {
  const workspace = workspaceOf(root);
  const files = findFiles(root, "packages")
    .filter((file) => SOURCE_FILE.test(file) && !TEST_FILE.test(file) && !file.endsWith(".d.ts"))
    .sort();
  const known = new Set(files);
  const findings: Finding[] = [];
  const add = (code: string, path: string, message: string) =>
    findings.push({ code, path, message });

  const grouped = new Map<string, EvidenceGroup>();
  for (const group of config.groups) {
    if (!isFile(join(root, group.test))) {
      add("evidence-orphan", group.test, `${group.test} (grouped test does not exist)`);
      continue;
    }
    const reachable = reachableFrom(root, workspace, group.test);
    for (const covered of group.covers) {
      if (!known.has(covered)) {
        add("evidence-orphan", covered, `${covered} (grouped file does not exist)`);
      } else if (!reachable.has(covered)) {
        add("evidence-unreached", covered, `${group.test} → ${covered} (never imported)`);
      } else grouped.set(covered, group);
    }
  }
  for (const path of Object.keys(config.exempt)) {
    if (!known.has(path)) add("evidence-orphan", path, `${path} (exempted file does not exist)`);
  }

  const entries = files.map((file): Entry => {
    const source = readFileSync(join(root, file), "utf8");
    const { program } = parseSync(file, source);
    const twin = twinOf(root, file);
    const group = grouped.get(file);
    const exemption = config.exempt[file];
    return {
      file,
      ...classify({
        behavior: hasBehavior(program),
        barrel: isBarrel(program.body as { type: string; source?: unknown }[]),
        ...(twin === undefined ? {} : { twin }),
        ...(group === undefined ? {} : { group }),
        ...(exemption === undefined ? {} : { exemption }),
      }),
    };
  });

  const missing = new Set(entries.filter((e) => e.kind === "missing").map((e) => e.file));
  const baseline = new Set(config.baseline);
  for (const file of missing) {
    add("evidence-missing", file, `${file} (behavior without a twin or reviewed mapping)`);
  }
  for (const path of baseline) {
    if (!missing.has(path)) {
      add("evidence-stale-baseline", path, `${path} (no longer missing: remove it)`);
    }
  }
  return { entries, findings };
};

/** A finding fails the run inside an enforced scope, unless it is reviewed legacy debt. */
export const isBlocking = (config: EvidenceConfig, finding: Finding): boolean =>
  finding.code !== "evidence-stale-baseline" &&
  config.enforced.some((scope) => finding.path.startsWith(scope)) &&
  !(finding.code === "evidence-missing" && config.baseline.includes(finding.path));

const main = async (): Promise<number> => {
  const flag = process.argv.indexOf("--root");
  const root = resolve(flag >= 0 ? (process.argv[flag + 1] ?? ".") : ".");
  const { evidenceConfig } = (await import(
    pathToFileURL(join(root, "evidence.config.ts")).href
  )) as { evidenceConfig: EvidenceConfig };
  const { entries, findings } = inventory(root, evidenceConfig);

  if (process.argv.includes("--list")) {
    for (const entry of entries) {
      const detail = entry.kind === "missing" ? "" : ` (${entry.detail})`;
      console.log(`${entry.kind.padEnd(7)} ${entry.file}${detail}`);
    }
  }
  let blocking = 0;
  for (const finding of findings) {
    const fails = isBlocking(evidenceConfig, finding);
    if (fails) blocking += 1;
    console.log(`${fails ? "error" : "warning"} ${finding.code}: ${finding.message}`);
  }
  const counts = (["twin", "grouped", "exempt", "missing"] as const)
    .map((kind) => `${entries.filter((entry) => entry.kind === kind).length} ${kind}`)
    .join(", ");
  const mode = evidenceConfig.enforced.length === 0 ? "report mode" : "enforced scopes";
  console.log(`evidence: ${counts}; ${blocking} blocking (${mode})`);
  return blocking === 0 ? 0 : 1;
};

if (import.meta.main) process.exitCode = await main();
