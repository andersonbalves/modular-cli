/**
 * Cross-project reference check (REQ-DEV-02, REQ-DEV-05).
 *
 *   node scripts/check-project-refs.ts [--root <dir>]
 *
 * A project must install from its own directory only. Fails on:
 *  - `link:`, `file:` or `portal:` specifiers (manifests, overrides, lockfile) that resolve outside the project;
 *  - `workspace:` dependencies on packages that are not part of this project;
 *  - a `-dev.` prerelease in a source manifest's own `version` (written only while publishing, then restored).
 * Tooling script (imperative shell): not product code, excluded from coverage.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { parse, parseAllDocuments } from "yaml";

const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
] as const;
const FILESYSTEM_SPEC = /^(?:.*@)?(link|file|portal):(.+)$/;

type Json = Record<string, unknown>;

const readJson = (path: string): Json => JSON.parse(readFileSync(path, "utf8")) as Json;
const readYaml = (path: string): Json => (parse(readFileSync(path, "utf8")) ?? {}) as Json;
/** pnpm 12 writes several YAML documents into one lockfile (environment and project). */
const readYamlDocuments = (path: string): Json[] =>
  parseAllDocuments(readFileSync(path, "utf8")).map((doc) => (doc.toJS() ?? {}) as Json);
const asRecord = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};

const findManifests = (root: string, dir: string): string[] => {
  if (!existsSync(join(root, dir))) return [];
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === "node_modules" || entry.name === "dist") return [];
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return findManifests(root, path);
    return entry.name === "package.json" ? [path] : [];
  });
};

const leavesProject = (root: string, fromDir: string, target: string): boolean => {
  const path = relative(root, resolve(root, fromDir, target));
  return path.startsWith("..") || resolve(path) === path;
};

const filesystemViolation = (root: string, fromDir: string, spec: string): string | undefined => {
  const match = FILESYSTEM_SPEC.exec(spec);
  if (!match) return undefined;
  return leavesProject(root, fromDir, match[2] ?? "")
    ? `${spec} resolves outside the project`
    : undefined;
};

type Finding = string;

const checkManifest = (
  root: string,
  manifestPath: string,
  projectNames: Set<string>,
): Finding[] => {
  const manifest = readJson(join(root, manifestPath));
  const dir = dirname(manifestPath);
  const specs: Array<[name: string, spec: string]> = [
    ...DEPENDENCY_FIELDS.flatMap((field) => Object.entries(asRecord(manifest[field]))),
    ...Object.entries(asRecord(manifest["overrides"])),
    ...Object.entries(asRecord(asRecord(manifest["pnpm"])["overrides"])),
  ].flatMap(([name, spec]) => (typeof spec === "string" ? [[name, spec] as [string, string]] : []));

  const findings = specs.flatMap(([name, spec]): Finding[] => {
    const outside = filesystemViolation(root, dir, spec);
    if (outside) return [`error project-ref: ${manifestPath} → ${name} (${outside})`];
    if (spec.startsWith("workspace:") && !projectNames.has(name)) {
      return [
        `error project-ref: ${manifestPath} → ${name} (${spec} is not a package of this project)`,
      ];
    }
    return [];
  });

  const version = manifest["version"];
  if (typeof version === "string" && version.includes("-dev.")) {
    findings.push(
      `error project-ref: ${manifestPath} → version ${version} (development prerelease versions must not be committed)`,
    );
  }
  return findings;
};

const checkWorkspaceYaml = (root: string): Finding[] =>
  existsSync(join(root, "pnpm-workspace.yaml"))
    ? Object.entries(asRecord(readYaml(join(root, "pnpm-workspace.yaml"))["overrides"])).flatMap(
        ([name, spec]) => {
          const outside =
            typeof spec === "string" ? filesystemViolation(root, ".", spec) : undefined;
          return outside ? [`error project-ref: pnpm-workspace.yaml → ${name} (${outside})`] : [];
        },
      )
    : [];

const checkLockfileDocument = (root: string, lock: Json): Finding[] => {
  const importers = Object.entries(asRecord(lock["importers"])).flatMap(([importer, value]) =>
    DEPENDENCY_FIELDS.flatMap((field) =>
      Object.entries(asRecord(asRecord(value)[field])).flatMap(([name, entry]) => {
        const version = asRecord(entry)["version"];
        const outside =
          typeof version === "string" ? filesystemViolation(root, importer, version) : undefined;
        return outside
          ? [`error project-ref: pnpm-lock.yaml → ${name} (importer ${importer}: ${outside})`]
          : [];
      }),
    ),
  );
  const resolved = ["packages", "snapshots"].flatMap((section) =>
    Object.keys(asRecord(lock[section])).flatMap((key) => {
      const outside = filesystemViolation(root, ".", key);
      return outside ? [`error project-ref: pnpm-lock.yaml → ${key} (${outside})`] : [];
    }),
  );
  return [...importers, ...resolved];
};

const checkLockfile = (root: string): Finding[] =>
  existsSync(join(root, "pnpm-lock.yaml"))
    ? readYamlDocuments(join(root, "pnpm-lock.yaml")).flatMap((lock) =>
        checkLockfileDocument(root, lock),
      )
    : [];

const main = (): number => {
  const flag = process.argv.indexOf("--root");
  const root = resolve(flag >= 0 ? (process.argv[flag + 1] ?? ".") : ".");
  const manifests = [
    ...(existsSync(join(root, "package.json")) ? ["package.json"] : []),
    ...findManifests(root, "packages"),
  ];
  const projectNames = new Set(
    manifests.flatMap((path) => {
      const name = readJson(join(root, path))["name"];
      return typeof name === "string" ? [name] : [];
    }),
  );
  const findings = [
    ...manifests.flatMap((path) => checkManifest(root, path, projectNames)),
    ...checkWorkspaceYaml(root),
    ...checkLockfile(root),
  ];
  if (findings.length === 0) {
    console.log(`check-project-refs: ok (${manifests.length} manifests)`);
    return 0;
  }
  console.error(findings.join("\n"));
  console.error(
    `check-project-refs: ${findings.length} violation${findings.length === 1 ? "" : "s"}`,
  );
  return 1;
};

process.exitCode = main();
