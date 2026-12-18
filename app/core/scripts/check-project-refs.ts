/**
 * Cross-project reference check (REQ-DEV-02, REQ-DEV-05, REQ-GATE-19).
 *
 *   node scripts/check-project-refs.ts [--root <dir>] [--staged | --rev <rev>]
 *
 * A project must install from its own directory only. Fails on:
 *  - `link:`, `file:` or `portal:` specifiers (manifests, overrides, lockfile) that resolve outside the project;
 *  - `workspace:` dependencies on packages that are not part of this project;
 *  - a `-dev.` prerelease in a source manifest's own `version` (written only while publishing, then restored).
 *
 * `--staged` checks the content of the Git index instead of the working tree: the pre-commit hook
 * uses it so a development link can never be committed. `--rev <rev>` does the same for a commit
 * (the pre-push hook checks `HEAD`). Both are strict. On the working tree, the references that a
 * recorded development link created (`.user/dev-link.json` at the repository root) are warnings,
 * unless `CI` is set. The hook and the manual command report the same findings.
 * Tooling script (imperative shell): not product code, excluded from coverage.
 */
import { execFileSync } from "node:child_process";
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

/** Where the files come from: the working tree, or the Git index with `--staged`. Paths are relative to the project. */
interface Source {
  readonly exists: (path: string) => boolean;
  readonly read: (path: string) => string;
  /** Paths of the files under `dir` that the check may read (manifests). */
  readonly manifestsUnder: (dir: string) => string[];
}

const git = (cwd: string, args: string[]): string =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

const isManifest = (path: string): boolean => path.split("/").at(-1) === "package.json";

const treeSource = (root: string): Source => ({
  exists: (path) => existsSync(join(root, path)),
  read: (path) => readFileSync(join(root, path), "utf8"),
  manifestsUnder: (dir) => findManifests(root, dir),
});

/**
 * The content of the project directory in the Git index (`ref` is empty) or in a commit (`ref` is
 * the revision). `git ls-files`, `git ls-tree` and `git show :./path` are relative to the project.
 */
const gitSource = (root: string, ref: string | undefined): Source => {
  const listing =
    ref === undefined
      ? git(root, ["ls-files", "-z", "--", "."])
      : git(root, ["ls-tree", "-r", "-z", "--name-only", ref, "--", "."]);
  const files = new Set(listing.split("\0").filter(Boolean));
  return {
    exists: (path) => files.has(path),
    read: (path) => git(root, ["show", `${ref ?? ""}:./${path}`]),
    manifestsUnder: (dir) =>
      [...files].filter(
        (path) =>
          path.startsWith(`${dir}/`) &&
          isManifest(path) &&
          !path.includes("/node_modules/") &&
          !path.includes("/dist/"),
      ),
  };
};

const readJson = (source: Source, path: string): Json => JSON.parse(source.read(path)) as Json;
const readYaml = (source: Source, path: string): Json => (parse(source.read(path)) ?? {}) as Json;
/** pnpm 12 writes several YAML documents into one lockfile (environment and project). */
const readYamlDocuments = (source: Source, path: string): Json[] =>
  parseAllDocuments(source.read(path)).map((doc) => (doc.toJS() ?? {}) as Json);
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

/** A violation. `link` names the dependency of a filesystem reference, so an active development link can excuse it. */
interface Finding {
  readonly text: string;
  readonly link?: string;
}

const checkManifest = (
  source: Source,
  manifestPath: string,
  projectNames: Set<string>,
  root: string,
): Finding[] => {
  const manifest = readJson(source, manifestPath);
  const dir = dirname(manifestPath);
  const specs: Array<[name: string, spec: string]> = [
    ...DEPENDENCY_FIELDS.flatMap((field) => Object.entries(asRecord(manifest[field]))),
    ...Object.entries(asRecord(manifest["overrides"])),
    ...Object.entries(asRecord(asRecord(manifest["pnpm"])["overrides"])),
  ].flatMap(([name, spec]) => (typeof spec === "string" ? [[name, spec] as [string, string]] : []));

  const findings = specs.flatMap(([name, spec]): Finding[] => {
    const outside = filesystemViolation(root, dir, spec);
    if (outside) {
      return [{ text: `project-ref: ${manifestPath} → ${name} (${outside})`, link: name }];
    }
    if (spec.startsWith("workspace:") && !projectNames.has(name)) {
      return [
        {
          text: `project-ref: ${manifestPath} → ${name} (${spec} is not a package of this project)`,
        },
      ];
    }
    return [];
  });

  const version = manifest["version"];
  if (typeof version === "string" && version.includes("-dev.")) {
    findings.push({
      text: `project-ref: ${manifestPath} → version ${version} (development prerelease versions must not be committed)`,
    });
  }
  return findings;
};

const checkWorkspaceYaml = (source: Source, root: string): Finding[] =>
  source.exists("pnpm-workspace.yaml")
    ? Object.entries(asRecord(readYaml(source, "pnpm-workspace.yaml")["overrides"])).flatMap(
        ([name, spec]): Finding[] => {
          const outside =
            typeof spec === "string" ? filesystemViolation(root, ".", spec) : undefined;
          return outside
            ? [{ text: `project-ref: pnpm-workspace.yaml → ${name} (${outside})`, link: name }]
            : [];
        },
      )
    : [];

const checkLockfileDocument = (root: string, lock: Json): Finding[] => {
  const importers = Object.entries(asRecord(lock["importers"])).flatMap(([importer, value]) =>
    DEPENDENCY_FIELDS.flatMap((field) =>
      Object.entries(asRecord(asRecord(value)[field])).flatMap(([name, entry]): Finding[] => {
        const version = asRecord(entry)["version"];
        const outside =
          typeof version === "string" ? filesystemViolation(root, importer, version) : undefined;
        return outside
          ? [
              {
                text: `project-ref: pnpm-lock.yaml → ${name} (importer ${importer}: ${outside})`,
                link: name,
              },
            ]
          : [];
      }),
    ),
  );
  const resolved = ["packages", "snapshots"].flatMap((section) =>
    Object.keys(asRecord(lock[section])).flatMap((key): Finding[] => {
      const outside = filesystemViolation(root, ".", key);
      return outside ? [{ text: `project-ref: pnpm-lock.yaml → ${key} (${outside})` }] : [];
    }),
  );
  return [...importers, ...resolved];
};

const checkLockfile = (source: Source, root: string): Finding[] =>
  source.exists("pnpm-lock.yaml")
    ? readYamlDocuments(source, "pnpm-lock.yaml").flatMap((lock) =>
        checkLockfileDocument(root, lock),
      )
    : [];

/** `CI` counts as set unless it is empty, `false` or `0` (same rule as the CLI, REQ-CMD-05). */
const isCi = (value: string | undefined): boolean =>
  value !== undefined && !["", "false", "0"].includes(value.trim().toLowerCase());

/**
 * The packages an active development link (REQ-DEV-11) excuses for this project, read from
 * `.user/dev-link.json` at the repository root. Empty when there is no record, no repository, or
 * this project is not linked.
 */
const activeLinks = (root: string): ReadonlySet<string> => {
  try {
    const top = git(root, ["rev-parse", "--show-toplevel"]).trim();
    const record = JSON.parse(readFileSync(join(top, ".user", "dev-link.json"), "utf8")) as {
      projects?: Record<string, unknown>;
      packages?: unknown;
    };
    const project = relative(top, root).split("\\").join("/");
    if (record.projects === undefined || !(project in record.projects)) return new Set();
    return new Set(Array.isArray(record.packages) ? (record.packages as string[]) : []);
  } catch {
    return new Set();
  }
};

const main = (): number => {
  const rootFlag = process.argv.indexOf("--root");
  const root = resolve(rootFlag >= 0 ? (process.argv[rootFlag + 1] ?? ".") : ".");
  const revFlag = process.argv.indexOf("--rev");
  const rev = revFlag >= 0 ? process.argv[revFlag + 1] : undefined;
  const strict = process.argv.includes("--staged") || rev !== undefined;
  const source =
    rev !== undefined
      ? gitSource(root, rev)
      : strict
        ? gitSource(root, undefined)
        : treeSource(root);
  const manifests = [
    ...(source.exists("package.json") ? ["package.json"] : []),
    ...source.manifestsUnder("packages"),
  ];
  const projectNames = new Set(
    manifests.flatMap((path) => {
      const name = readJson(source, path)["name"];
      return typeof name === "string" ? [name] : [];
    }),
  );
  const findings = [
    ...manifests.flatMap((path) => checkManifest(source, path, projectNames, root)),
    ...checkWorkspaceYaml(source, root),
    ...checkLockfile(source, root),
  ];
  // The index and CI never excuse a link; the working tree excuses only what a recorded link made.
  const excused = strict || isCi(process.env["CI"]) ? new Set<string>() : activeLinks(root);
  const warnings = findings.filter((f) => f.link !== undefined && excused.has(f.link));
  const errors = findings.filter((f) => !warnings.includes(f));
  for (const warning of warnings) console.warn(`warning ${warning.text} [active development link]`);
  if (errors.length === 0) {
    const note =
      warnings.length === 0 ? "" : `, ${warnings.length} warning(s): development link active`;
    console.log(`check-project-refs: ok (${manifests.length} manifests${note})`);
    return 0;
  }
  console.error(errors.map((f) => `error ${f.text}`).join("\n"));
  console.error(`check-project-refs: ${errors.length} violation${errors.length === 1 ? "" : "s"}`);
  return 1;
};

try {
  process.exitCode = main();
} catch (error) {
  const text =
    error instanceof Error ? error.message.split("\n").slice(0, 2).join(" ") : String(error);
  console.error(`check-project-refs: cannot read the files to check (${text})`);
  process.exitCode = 1;
}
