/**
 * Test evidence inventory and test naming (REQ-GATE-13, REQ-GATE-18).
 *
 *   node scripts/evidence.ts [--root <dir>] [--list]
 *
 * Classifies every product source file as twin, exempt or missing: only `<name>.test.ts(x)` beside
 * it is evidence. Test files anywhere in the project declare their type by suffix. Findings
 * fail the run inside an enforced scope (missing evidence) or always (test names), per
 * `evidence.config.ts`.
 * Identical in every project. Tooling script (imperative shell): not product code.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseSync } from "oxc-parser";

export interface EvidenceConfig {
  /** Path prefixes where a finding fails the run; `[]` is report mode. */
  readonly enforced: readonly string[];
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
  readonly exemption?: string;
}

export type Classification =
  | { readonly kind: "twin"; readonly detail: string }
  | { readonly kind: "exempt"; readonly detail: string }
  | { readonly kind: "missing" };

export const classify = (facts: FileFacts): Classification => {
  if (facts.twin !== undefined) return { kind: "twin", detail: facts.twin };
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

/** Installed or built trees: nothing authored in this project lives there. */
const SKIPPED = new Set(["node_modules", "dist", "target"]);

const findFiles = (root: string, dir: string): string[] =>
  !existsSync(join(root, dir))
    ? []
    : readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
        if (SKIPPED.has(entry.name) || entry.name.startsWith(".")) return [];
        const path = `${dir}/${entry.name}`;
        return entry.isDirectory() ? findFiles(root, path) : [path];
      });

const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();

const TEST_FILE = /\.test\.tsx?$/;
const SOURCE_FILE = /^packages\/(?:.*\/)?src\/.*\.tsx?$/;

const twinOf = (root: string, file: string): string | undefined => {
  const stem = file.replace(/\.tsx?$/, "");
  return [`${stem}.test.ts`, `${stem}.test.tsx`].find((path) => isFile(join(root, path)));
};

const ACCEPTED = ".test, .int.test, .pbt.test, .contract.test or .gate.test";
const RETIRED_SUFFIX = /\.(integration|registry|spec)\.test\.tsx?$/;
const TYPED_SUFFIX = /\.(int|pbt|contract|gate)\.test\.tsx?$/;
const PROPERTY_SUFFIX = /\.pbt\.test\.tsx?$/;

export interface TestFacts {
  readonly path: string;
  /** A source file with the same stem sits beside the test. */
  readonly hasSource: boolean;
  readonly importsFastCheck: boolean;
}

/** Why a test file's name contradicts its place or content; empty when it does not. */
export const namingProblems = (facts: TestFacts): string[] => {
  const problems: string[] = [];
  if (RETIRED_SUFFIX.test(facts.path)) {
    problems.push(`retired suffix: use ${ACCEPTED}`);
  } else if (
    facts.path.startsWith("packages/") &&
    !TYPED_SUFFIX.test(facts.path) &&
    !facts.hasSource
  ) {
    problems.push(`no source named like it: add a type suffix (${ACCEPTED}) or rename`);
  }
  if (facts.importsFastCheck && !PROPERTY_SUFFIX.test(facts.path)) {
    problems.push("imports fast-check outside a .pbt.test file");
  }
  return problems;
};

const FAST_CHECK = /^(?:fast-check|@fast-check\/.+)$/;

/** Every module a file loads: static imports, re-exports and literal dynamic imports. */
const loadedModules = (path: string, source: string): string[] => {
  const { module } = parseSync(path, source);
  return [
    ...module.staticImports.map((entry) => entry.moduleRequest.value),
    ...module.staticExports.flatMap((statement) =>
      statement.entries.flatMap((entry) => entry.moduleRequest?.value ?? []),
    ),
    ...module.dynamicImports.map(({ moduleRequest }) =>
      source.slice(moduleRequest.start, moduleRequest.end).replace(/^["'`]|["'`]$/g, ""),
    ),
  ];
};

const testFacts = (root: string, path: string): TestFacts => {
  const stem = path.replace(TEST_FILE, "");
  return {
    path,
    hasSource: isFile(join(root, `${stem}.ts`)) || isFile(join(root, `${stem}.tsx`)),
    importsFastCheck: loadedModules(path, readFileSync(join(root, path), "utf8")).some((name) =>
      FAST_CHECK.test(name),
    ),
  };
};

type Entry = { readonly file: string } & Classification;
type Finding = { readonly code: string; readonly path: string; readonly message: string };

export const inventory = (
  root: string,
  config: EvidenceConfig,
): { entries: Entry[]; findings: Finding[] } => {
  const packaged = findFiles(root, "packages");
  const files = packaged
    .filter((file) => SOURCE_FILE.test(file) && !TEST_FILE.test(file) && !file.endsWith(".d.ts"))
    .sort();
  const known = new Set(files);
  const findings: Finding[] = [];
  const add = (code: string, path: string, message: string) =>
    findings.push({ code, path, message });

  for (const path of Object.keys(config.exempt)) {
    if (!known.has(path)) add("evidence-orphan", path, `${path} (exempted file does not exist)`);
  }

  const entries = files.map((file): Entry => {
    const source = readFileSync(join(root, file), "utf8");
    const { program } = parseSync(file, source);
    const twin = twinOf(root, file);
    const exemption = config.exempt[file];
    return {
      file,
      ...classify({
        behavior: hasBehavior(program),
        barrel: isBarrel(program.body as { type: string; source?: unknown }[]),
        ...(twin === undefined ? {} : { twin }),
        ...(exemption === undefined ? {} : { exemption }),
      }),
    };
  });

  const missing = new Set(entries.filter((e) => e.kind === "missing").map((e) => e.file));
  const baseline = new Set(config.baseline);
  for (const file of missing) {
    add("evidence-missing", file, `${file} (behavior without a unit twin)`);
  }
  for (const path of baseline) {
    if (!missing.has(path)) {
      add("evidence-stale-baseline", path, `${path} (no longer missing: remove it)`);
    }
  }
  const others = readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name !== "packages")
    .filter((e) => !SKIPPED.has(e.name) && !e.name.startsWith("."))
    .flatMap((e) => findFiles(root, e.name));
  for (const path of [...packaged, ...others].filter((p) => TEST_FILE.test(p))) {
    for (const problem of namingProblems(testFacts(root, path))) {
      add("test-naming", path, `${path} (${problem})`);
    }
  }
  return { entries, findings };
};

/**
 * Naming findings always fail. Other findings fail inside an enforced scope,
 * unless they are reviewed legacy debt.
 */
export const isBlocking = (config: EvidenceConfig, finding: Finding): boolean => {
  if (finding.code === "test-naming") return true;
  return (
    finding.code !== "evidence-stale-baseline" &&
    config.enforced.some((scope) => finding.path.startsWith(scope)) &&
    !(finding.code === "evidence-missing" && config.baseline.includes(finding.path))
  );
};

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
  const counts = (["twin", "exempt", "missing"] as const)
    .map((kind) => `${entries.filter((entry) => entry.kind === kind).length} ${kind}`)
    .join(", ");
  const mode = evidenceConfig.enforced.length === 0 ? "report mode" : "enforced scopes";
  console.log(`evidence: ${counts}; ${blocking} blocking (${mode})`);
  return blocking === 0 ? 0 : 1;
};

if (import.meta.main) process.exitCode = await main();
