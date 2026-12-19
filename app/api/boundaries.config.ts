/**
 * Layer and package boundary matrix (REQ-GATE-05, REQ-GATE-06).
 * Identical in every project so a project can move to its own repository unchanged.
 * Sources: Flow-First FCIS layer rules; app/api and app/core docs/adr/0001-package-boundaries.md.
 */

const SCOPE = "@modular-cli/";

export type LayerRule = {
  name: string;
  comment: string;
  /** Layer the importing file lives in, as a path regexp relative to a package (`src/...`). */
  from: string;
  /** Layers it must not import. */
  to: string;
};

const SRC = "^packages/(?:[^/]+/|modules/[^/]+/)src/";

export const layerRules: LayerRule[] = [
  {
    name: "layer-domain-isolated",
    comment: "domain/ imports only domain/ and pure libraries",
    from: `${SRC}domain/`,
    to: `${SRC}(?:application|adapters|tui|bootstrap)/`,
  },
  {
    name: "layer-application-no-shell",
    comment: "application/ does not import adapters/inbound/, tui/ or bootstrap/",
    from: `${SRC}application/`,
    to: `${SRC}(?:adapters/inbound|tui|bootstrap)/`,
  },
  {
    name: "layer-ui-no-outbound-or-bootstrap",
    comment: "tui/ and adapters/inbound/ do not import adapters/outbound/ or bootstrap/",
    from: `${SRC}(?:tui|adapters/inbound)/`,
    to: `${SRC}(?:adapters/outbound|bootstrap)/`,
  },
];

/** Packages by name; allowed lists keep the order of the ADRs, which is the order printed in failures. */
const named: Record<string, readonly string[]> = {
  "@modular-cli/sdk": ["ui-core"],
  "@modular-cli/ui-core": [],
  "@modular-cli/tui-components": ["sdk", "ui-core"],
  "@modular-cli/agent-client": ["sdk", "tui-components"],
  "@modular-cli/module-api": ["sdk"],
  "@modular-cli/engine": ["sdk", "module-api"],
};

const MODULE_ALLOWED = ["module-api", "sdk", "tui-components"] as const;
const ADDON_ALLOWED = ["sdk", "tui-components", "agent-client"] as const;

export type PackageKind =
  | "sdk"
  | "ui-core"
  | "tui-components"
  | "agent-client"
  | "module-api"
  | "engine"
  | "cli"
  | "module"
  | "addon";

export type PackageInfo = { name: string; dir: string };

export const kindOf = ({ name, dir }: PackageInfo): PackageKind => {
  if (name === "@modular-cli/cli") return "cli";
  if (name in named) return name.slice(SCOPE.length) as PackageKind;
  return /(^|\/)modules\/[^/]+$/.test(dir) ? "module" : "addon";
};

/** Short names (without the scope) of the `@modular-cli` packages this package may depend on, or `"all"` for the cli. */
export const allowedFor = (pkg: PackageInfo): readonly string[] | "all" => {
  const kind = kindOf(pkg);
  if (kind === "cli") return "all";
  if (kind === "module") return MODULE_ALLOWED;
  if (kind === "addon") return ADDON_ALLOWED;
  return named[pkg.name] ?? [];
};

export const describeAllowed = (allowed: readonly string[] | "all"): string =>
  allowed === "all" ? "every package" : allowed.length === 0 ? "nothing" : allowed.join(", ");

/** Packages whose sources may import only themselves and that declare no runtime dependency (REQ-VIS-01). */
export const PURE_PACKAGES: readonly string[] = ["@modular-cli/ui-core"];

export type ColorScope = {
  name: string;
  /** Path regexp relative to the project root of the files that must take colors from semantic tokens. */
  include: string;
  /** Path regexp of the files inside the scope that define the palettes. */
  exclude?: string;
};

/** Shared rendering code takes colors from semantic tokens only (REQ-VIS-04); test files are never checked. */
export const colorLiteralScopes: readonly ColorScope[] = [
  {
    name: "ui-core",
    include: "^packages/ui-core/src/",
    exclude: "/domain/theme/palettes\\.ts$",
  },
  { name: "host renderer", include: "^packages/cli/src/.*/render-[^/]*\\.tsx?$" },
];
