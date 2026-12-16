/**
 * Layer and package boundary checker (REQ-GATE-05, REQ-GATE-06).
 *
 *   node scripts/boundaries.ts [--root <dir>]
 *
 * Imports are checked with dependency-cruiser using the swc parser: TypeScript 7 has no JavaScript
 * compiler API, so nothing here asks the TypeScript package to parse code. Declared dependencies in
 * every package.json are checked too, which catches a forbidden dependency before any import exists.
 * Tooling script (imperative shell): not product code, excluded from coverage.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, normalize, relative, resolve } from "node:path";
import { cruise, type IViolation } from "dependency-cruiser";
import { parseSync } from "oxc-parser";
import {
  allowedFor,
  describeAllowed,
  layerRules,
  migratedFlows,
  type PackageInfo,
} from "../boundaries.config.ts";

const SCOPE = "@modular-cli/";
const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
] as const;

type Manifest = { name?: string } & Partial<
  Record<(typeof DEPENDENCY_FIELDS)[number], Record<string, string>>
>;
type Workspace = (PackageInfo & { manifestPath: string; manifest: Manifest })[];

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const findFiles = (root: string, dir: string): string[] =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "node_modules" || entry.name === "dist") return [];
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? findFiles(root, path) : [path];
  });

const findManifests = (root: string): string[] =>
  findFiles(root, "packages").filter((path) => path.endsWith("/package.json"));

const readWorkspace = (root: string): Workspace =>
  findManifests(root).flatMap((manifestPath) => {
    const manifest = JSON.parse(readFileSync(join(root, manifestPath), "utf8")) as Manifest;
    const dir = manifestPath.replace(/\/package\.json$/, "");
    return manifest.name ? [{ name: manifest.name, dir, manifestPath, manifest }] : [];
  });

/** Dependency-cruiser regexp matching any `@modular-cli/*` module the package may not use. */
const forbiddenScopeTarget = (pkg: PackageInfo): string => {
  const allowed = allowedFor(pkg);
  if (allowed === "all") return "$^"; // matches nothing
  const permitted = [...allowed, pkg.name.slice(SCOPE.length)].map(escapeRegExp).join("|");
  return `(?:^|node_modules/)${escapeRegExp(SCOPE)}(?!(?:${permitted})(?:/|$))`;
};

const buildRuleSet = (workspace: Workspace) => ({
  forbidden: [
    ...layerRules.map((rule) => ({
      name: rule.name,
      comment: rule.comment,
      severity: "error" as const,
      from: { path: rule.from },
      to: { path: rule.to, ...(rule.staticOnly === true ? { dynamic: false } : {}) },
    })),
    ...workspace.map((pkg) => ({
      name: "package-boundary",
      comment: `${pkg.name} may depend on: ${describeAllowed(allowedFor(pkg))}`,
      severity: "error" as const,
      from: { path: `^${escapeRegExp(pkg.dir)}/` },
      to: { path: forbiddenScopeTarget(pkg) },
    })),
  ],
});

const checkManifests = (workspace: Workspace): string[] =>
  workspace.flatMap((pkg) => {
    const allowed = allowedFor(pkg);
    if (allowed === "all") return [];
    const permitted = new Set([...allowed.map((short) => SCOPE + short), pkg.name]);
    return DEPENDENCY_FIELDS.flatMap((field) =>
      Object.keys(pkg.manifest[field] ?? {})
        .filter((dependency) => dependency.startsWith(SCOPE) && !permitted.has(dependency))
        .map(
          (dependency) =>
            `error package-boundary: ${pkg.manifestPath} → ${dependency} (${field}); ${pkg.name} may depend only on: ${describeAllowed(allowed)}`,
        ),
    );
  });

const PURE_FILE = /(?:^|\/)src\/(?:.*\/)?domain\/.*\.tsx?$|\.state\.tsx?$/;

/** Every argument-less `new Date()` in the node tree, as source offsets. */
const clockReads = (node: unknown): number[] => {
  if (Array.isArray(node)) return node.flatMap(clockReads);
  if (node === null || typeof node !== "object") return [];
  const { type, callee, arguments: args, start } = node as Record<string, unknown>;
  const here =
    type === "NewExpression" &&
    (callee as { type?: string; name?: string } | undefined)?.type === "Identifier" &&
    (callee as { name?: string }).name === "Date" &&
    Array.isArray(args) &&
    args.length === 0
      ? [start as number]
      : [];
  return [...here, ...Object.values(node).flatMap(clockReads)];
};

const position = (source: string, offset: number): string => {
  const before = source.slice(0, offset).split("\n");
  return `${before.length}:${(before.at(-1)?.length ?? 0) + 1}`;
};

/** oxlint has no `no-restricted-syntax`, so the clock read in D5 is checked on the AST here. */
const checkPurity = (root: string): string[] =>
  findFiles(root, "packages")
    .filter((file) => PURE_FILE.test(file))
    .flatMap((file) => {
      const source = readFileSync(join(root, file), "utf8");
      return clockReads(parseSync(file, source).program).map(
        (offset) =>
          `error purity-new-date: ${file}:${position(source, offset)} → new Date() reads the clock; pass the instant in as an argument`,
      );
    });

const MARKDOWN_LINK = /\[[^\]]*\]\(([^)\s]+)\)/g;
const TEST_FILE = /\.test\.tsx?$/;

/** Relative link targets of a README, without anchors; external links and pure anchors are skipped. */
const relativeLinks = (markdown: string): string[] =>
  [...markdown.matchAll(MARKDOWN_LINK)]
    .map((match) => match[1]!.split("#")[0]!)
    .filter((target) => target !== "" && !/^[a-z][a-z0-9+.-]*:/i.test(target));

/**
 * Navigation of migrated flows (REQ-GATE-12): entry, diagram, README with linked tests and no stale
 * link. A listed flow is checked once its directory exists; flows not listed are never read.
 */
const checkFlowNavigation = (root: string): string[] =>
  migratedFlows
    .filter((flow) => existsSync(join(root, flow)))
    .flatMap((flow) => {
      const problem = (path: string, reason: string) =>
        `error flow-navigation: ${flow} → ${path} (${reason})`;
      const required = [
        ["flow.ts", "missing flow entry"],
        ["flow.mmd", "missing flow diagram"],
        ["README.md", "missing flow README"],
      ] as const;
      const missing = required
        .filter(([file]) => !existsSync(join(root, flow, file)))
        .map(([file, reason]) => problem(`${flow}/${file}`, reason));
      const readmePath = join(root, flow, "README.md");
      if (!existsSync(readmePath)) return missing;

      const links = relativeLinks(readFileSync(readmePath, "utf8")).map((target) =>
        normalize(`${flow}/${target}`),
      );
      const stale = [...new Set(links)]
        .filter((path) => !existsSync(join(root, path)))
        .filter((path) => !required.some(([file]) => path === `${flow}/${file}`))
        .map((path) => problem(path, "stale link in README.md"));
      const evidence = [
        ...(links.includes(`${flow}/flow.mmd`)
          ? []
          : [problem(`${flow}/README.md`, "README.md does not link flow.mmd")]),
        ...(links.some((path) => TEST_FILE.test(path))
          ? []
          : [problem(`${flow}/README.md`, "traceability table links no test")]),
      ];
      return [...missing, ...stale, ...evidence];
    });

const describeViolation = (violation: IViolation, workspace: Workspace): string => {
  const base = `error ${violation.rule.name}: ${violation.from} → ${violation.to}`;
  if (violation.rule.name !== "package-boundary") return base;
  const owner = workspace.find((pkg) => violation.from.startsWith(`${pkg.dir}/`));
  return owner
    ? `${base}; ${owner.name} may depend only on: ${describeAllowed(allowedFor(owner))}`
    : base;
};

const main = async (): Promise<number> => {
  const flag = process.argv.indexOf("--root");
  const root = resolve(flag >= 0 ? (process.argv[flag + 1] ?? ".") : ".");
  const workspace = readWorkspace(root);

  const result = await cruise(
    ["packages"],
    {
      baseDir: root,
      validate: true,
      ruleSet: buildRuleSet(workspace),
      parser: "swc",
      tsPreCompilationDeps: true,
      moduleSystems: ["es6", "cjs"],
      exclude: { path: ["node_modules", "/dist/"] },
      doNotFollow: { path: "node_modules" },
    },
    { extensions: [".ts", ".tsx", ".js", ".mjs", ".json"] },
  );

  const output = result.output;
  if (typeof output === "string") throw new Error("dependency-cruiser returned a formatted report");
  const lines = [
    ...checkManifests(workspace),
    ...checkPurity(root),
    ...checkFlowNavigation(root),
    ...output.summary.violations
      .filter((violation) => violation.type === "dependency")
      .map((violation) => describeViolation(violation, workspace)),
  ];

  if (lines.length === 0) {
    console.log(
      `boundaries: ok (${output.summary.totalCruised} modules in ${relative(process.cwd(), root) || "."})`,
    );
    return 0;
  }
  console.error(lines.join("\n"));
  console.error(`boundaries: ${lines.length} violation${lines.length === 1 ? "" : "s"}`);
  return 1;
};

process.exitCode = await main();
