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
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, dirname, join, normalize, relative, resolve } from "node:path";
import { cruise, type IViolation } from "dependency-cruiser";
import { parseSync } from "oxc-parser";
import {
  allowedFor,
  colorLiteralScopes,
  compositionRule,
  describeAllowed,
  kindOf,
  layerRules,
  migratedFlows,
  PURE_PACKAGES,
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
    ...workspace
      .filter((pkg) => ["addon", "agent-client"].includes(kindOf(pkg)))
      .map((pkg) => ({
        name: "addons-spawn-through-port",
        comment: `${pkg.name} starts processes through the process port (REQ-PORT-11), never node:child_process`,
        severity: "error" as const,
        from: { path: `^${escapeRegExp(pkg.dir)}/src/` },
        to: { path: "^(?:node:)?child_process$", dependencyTypes: ["core" as const] },
      })),
    ...workspace.map((pkg) => ({
      name: "package-boundary",
      comment: `${pkg.name} may depend on: ${describeAllowed(allowedFor(pkg))}`,
      severity: "error" as const,
      from: { path: `^${escapeRegExp(pkg.dir)}/` },
      to: { path: forbiddenScopeTarget(pkg) },
    })),
    ...workspace
      .filter((pkg) => PURE_PACKAGES.includes(pkg.name))
      .map((pkg) => ({
        name: "ui-core-pure",
        comment: `${pkg.name} imports only its own files: no Node.js module, no npm package`,
        severity: "error" as const,
        from: { path: `^${escapeRegExp(pkg.dir)}/src/` },
        to: {
          dependencyTypes: [
            "core",
            "npm",
            "npm-dev",
            "npm-peer",
            "npm-optional",
            "npm-bundled",
            "npm-no-pkg",
            "npm-unknown",
          ] as (
            | "core"
            | "npm"
            | "npm-dev"
            | "npm-peer"
            | "npm-optional"
            | "npm-bundled"
            | "npm-no-pkg"
            | "npm-unknown"
          )[],
        },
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

const RUNTIME_FIELDS = ["dependencies", "peerDependencies", "optionalDependencies"] as const;

/** A pure package declares no runtime dependency at all, scoped or not (REQ-VIS-01). */
const checkPureManifests = (workspace: Workspace): string[] =>
  workspace
    .filter((pkg) => PURE_PACKAGES.includes(pkg.name))
    .flatMap((pkg) =>
      RUNTIME_FIELDS.flatMap((field) =>
        Object.keys(pkg.manifest[field] ?? {}).map(
          (dependency) =>
            `error ui-core-pure: ${pkg.manifestPath} → ${dependency} (${field}); ${pkg.name} declares no runtime dependency`,
        ),
      ),
    );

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

const TEST_FILE = /\.test\.tsx?$/;

type EdgeKind = "static import" | "dynamic import" | "re-export";
type Edge = { specifier: string; kind: EdgeKind };

/** Value edges of a module; type-only imports and re-exports carry no adapter and are left out. */
const valueEdges = (file: string, source: string): Edge[] => {
  const { module } = parseSync(file, source);
  const imports = module.staticImports
    .filter((entry) => entry.entries.length === 0 || entry.entries.some((item) => !item.isType))
    .map((entry): Edge => ({ specifier: entry.moduleRequest.value, kind: "static import" }));
  // Also covers `import { x } from "m"; export { x }`: the parser links the export to "m".
  const reexports = module.staticExports
    .flatMap((entry) => entry.entries)
    .flatMap((item): Edge[] =>
      item.moduleRequest !== null && !item.isType
        ? [{ specifier: item.moduleRequest.value, kind: "re-export" }]
        : [],
    );
  const dynamic = module.dynamicImports.flatMap((entry): Edge[] => {
    const literal = /^(["'`])([^"'`$]*)\1$/.exec(
      source.slice(entry.moduleRequest.start, entry.moduleRequest.end),
    );
    return literal === null ? [] : [{ specifier: literal[2]!, kind: "dynamic import" }];
  });
  return [...imports, ...reexports, ...dynamic];
};

const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();

/** Resolves a relative specifier the way the sources write it (`.js` for a `.ts` file). */
const resolveLocal = (root: string, from: string, specifier: string): string | undefined => {
  if (!specifier.startsWith(".")) return undefined;
  const base = normalize(join(dirname(from), specifier));
  const candidates = [
    base,
    base.replace(/\.(m?)js(x?)$/, ".$1ts$2"),
    `${base}.ts`,
    `${base}.tsx`,
    `${base}/index.ts`,
  ];
  return candidates.find((candidate) => isFile(join(root, candidate)));
};

/**
 * Concrete adapter selection outside composition roots (REQ-GATE-11). Every value edge of a file in
 * scope is followed through re-exports only, with a visited set so cyclic graphs terminate.
 */
const checkComposition = (root: string): string[] => {
  const scope = compositionRule.from.map((pattern) => new RegExp(pattern));
  const adapter = new RegExp(compositionRule.to);
  const edgesCache = new Map<string, Edge[]>();
  const edgesOf = (file: string): Edge[] => {
    let edges = edgesCache.get(file);
    if (edges === undefined) {
      edges = valueEdges(file, readFileSync(join(root, file), "utf8"));
      edgesCache.set(file, edges);
    }
    return edges;
  };

  /** Paths from the last file of `chain` to an adapter through its re-exports only. */
  const pathsToAdapter = (chain: readonly string[], visited: Set<string>): string[][] => {
    const file = chain.at(-1)!;
    return edgesOf(file)
      .filter((edge) => edge.kind === "re-export")
      .flatMap((edge) => {
        const target = resolveLocal(root, file, edge.specifier);
        if (target === undefined || visited.has(target)) return [];
        if (adapter.test(target)) return [[...chain, target]];
        visited.add(target);
        return pathsToAdapter([...chain, target], visited);
      });
  };

  /** Every chain from a file in scope to an adapter, named by the kind of its first edge. */
  const violations = (file: string): { path: string[]; kind: EdgeKind }[] =>
    edgesOf(file).flatMap((edge) => {
      const target = resolveLocal(root, file, edge.specifier);
      if (target === undefined) return [];
      if (adapter.test(target)) return [{ path: [file, target], kind: edge.kind }];
      return pathsToAdapter([file, target], new Set([file, target])).map((path) => ({
        path,
        kind: edge.kind,
      }));
    });

  const files = findFiles(root, "packages").filter(
    (file) =>
      /\.tsx?$/.test(file) && !TEST_FILE.test(file) && scope.some((pattern) => pattern.test(file)),
  );
  const lines = files.flatMap((file) =>
    violations(file).map(
      ({ path, kind }) =>
        `error ${compositionRule.name}: ${path.join(" → ")} (${kind}); ${compositionRule.comment}`,
    ),
  );
  return [...new Set(lines)];
};

const MARKDOWN_LINK = /\[[^\]]*\]\(([^)\s]+)\)/g;

/** Relative link targets of a README, without anchors; external links and pure anchors are skipped. */
const relativeLinks = (markdown: string): string[] =>
  [...markdown.matchAll(MARKDOWN_LINK)]
    .map((match) => match[1]!.split("#")[0]!)
    .filter((target) => target !== "" && !/^[a-z][a-z0-9+.-]*:/i.test(target));

const FLOW_ENTRY_FILE = /^.+\.flow\.ts$/;

/**
 * Navigation of migrated flows (REQ-GATE-12): exactly one `<name>.flow.ts` entry, a matching
 * `<name>.flow.mmd` diagram, and a README with linked tests and no stale link. A listed flow is
 * checked once its directory exists; flows not listed are never read.
 */
const checkFlowNavigation = (root: string): string[] =>
  migratedFlows
    .filter((flow) => existsSync(join(root, flow)))
    .flatMap((flow) => {
      const problem = (path: string, reason: string) =>
        `error flow-navigation: ${flow} → ${path} (${reason})`;
      const files = readdirSync(join(root, flow), { withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name)
        .sort();
      const entries = files.filter((file) => FLOW_ENTRY_FILE.test(file));
      const missing: string[] = [];
      let diagramFile: string | undefined;

      if (entries.length === 0) {
        missing.push(problem(`${flow}/*.flow.ts`, "missing flow entry"));
      } else if (entries.length > 1) {
        missing.push(
          problem(
            `${flow}/*.flow.ts`,
            `expected a single *.flow.ts entry, found ${entries.join(", ")}`,
          ),
        );
      } else {
        diagramFile = entries[0]!.replace(/\.flow\.ts$/, ".flow.mmd");
        if (!files.includes(diagramFile)) {
          missing.push(problem(`${flow}/${diagramFile}`, "missing flow diagram"));
        }
      }

      const readmePath = join(root, flow, "README.md");
      if (!existsSync(readmePath)) {
        missing.push(problem(`${flow}/README.md`, "missing flow README"));
        return missing;
      }

      const links = relativeLinks(readFileSync(readmePath, "utf8")).map((target) =>
        normalize(`${flow}/${target}`),
      );
      const skipped = new Set(diagramFile === undefined ? [] : [`${flow}/${diagramFile}`]);
      const stale = [...new Set(links)]
        .filter((path) => !existsSync(join(root, path)) && !skipped.has(path))
        .map((path) => problem(path, "stale link in README.md"));
      const evidence = [
        ...(diagramFile === undefined || links.includes(`${flow}/${diagramFile}`)
          ? []
          : [problem(`${flow}/README.md`, `README.md does not link ${diagramFile}`)]),
        ...(links.some((path) => TEST_FILE.test(path))
          ? []
          : [problem(`${flow}/README.md`, "traceability table links no test")]),
      ];
      return [...missing, ...stale, ...evidence];
    });

const COLOR_LITERALS: readonly RegExp[] = [
  /["'`]#[0-9a-fA-F]{3,8}["'`]/u,
  /\b(?:rgba?|hsla?)\(/u,
  new RegExp(String.raw`(?:\\u001b|\\x1b|\\033|\u001b)\[[0-9;]*m`, "u"),
  /\b(?:color|backgroundColor|borderColor)\s*=\s*["'{]/u,
  /\bcolor\s*:\s*["'`]/u,
];

const withoutComments = (source: string): string =>
  source
    .replace(/\/\*[\s\S]*?\*\//gu, (block) => block.replace(/[^\n]/gu, " "))
    .replace(/\/\/.*$/gmu, "");

/** Literal colors outside the palette definitions in shared rendering code (REQ-VIS-04). */
const checkColorLiterals = (root: string): string[] =>
  findFiles(root, "packages")
    .filter((file) => /\.tsx?$/u.test(file) && !/\.test\.tsx?$/u.test(file))
    .flatMap((file) => {
      const scope = colorLiteralScopes.find(
        (candidate) =>
          new RegExp(candidate.include, "u").test(file) &&
          !(candidate.exclude && new RegExp(candidate.exclude, "u").test(file)),
      );
      if (!scope) return [];
      const lines = withoutComments(readFileSync(join(root, file), "utf8")).split("\n");
      return lines.flatMap((line, index) =>
        COLOR_LITERALS.some((pattern) => pattern.test(line))
          ? [
              `error color-literal: ${file}:${index + 1} → literal color in ${scope.name}; resolve a semantic token from the palette instead`,
            ]
          : [],
      );
    });

const GENERIC_NAMES: Readonly<Record<string, string>> = {
  "flow.ts": "<name>.flow.ts",
  "flow.tsx": "<name>.flow.tsx",
  "flow.mmd": "<name>.flow.mmd",
  "flows.ts": "<module>.flows.ts",
  "handlers.ts": "<module>.handlers.ts",
  "handlers.tsx": "<module>.handlers.tsx",
};

const NAMED_FLOW_OR_HANDLER = /\.flow\.tsx?$|\.flow\.mmd$|\.flows\.ts$|\.handlers\.tsx?$/;

/**
 * Distinct descriptive names for flow sources, flow diagrams and handler files (REQ-GATE-17).
 * Pure classification over paths relative to the project root.
 */
export const classifyFlowNames = (files: readonly string[]): string[] => {
  const generic: string[] = [];
  const byName = new Map<string, string[]>();

  for (const file of files) {
    const name = basename(file);
    const expected = GENERIC_NAMES[name];
    if (expected !== undefined) {
      generic.push(`error flow-naming: ${file} (use ${expected})`);
      continue;
    }
    if (NAMED_FLOW_OR_HANDLER.test(name)) {
      const group = byName.get(name) ?? [];
      group.push(file);
      byName.set(name, group);
    }
  }

  const duplicates = [...byName.entries()]
    .filter(([, paths]) => paths.length > 1)
    .map(
      ([name, paths]) =>
        `error flow-naming: ${[...paths].sort().join(", ")} (duplicate ${name}; use a distinct name)`,
    );

  return [...generic, ...duplicates];
};

export const checkFlowNaming = (root: string): string[] =>
  classifyFlowNames(findFiles(root, "packages"));

const describeViolation = (violation: IViolation, workspace: Workspace): string => {
  const base = `error ${violation.rule.name}: ${violation.from} → ${violation.to}`;
  if (violation.rule.name === "addons-spawn-through-port")
    return `${base}; use the process port from the context (REQ-PORT-11)`;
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
    ...checkPureManifests(workspace),
    ...checkPurity(root),
    ...checkColorLiterals(root),
    ...checkFlowNaming(root),
    ...checkFlowNavigation(root),
    ...checkComposition(root),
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

if (import.meta.main) process.exitCode = await main();
