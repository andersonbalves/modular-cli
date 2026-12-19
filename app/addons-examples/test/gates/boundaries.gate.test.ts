import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { clearScratch, projectRoot, runNode, stageFile, stageFixture } from "./support.ts";

const NS = "boundaries";
beforeAll(() => clearScratch(NS));
afterAll(() => clearScratch(NS));

type Files = Record<string, string>;

/** Stages a workspace made of the given files and runs the real `boundaries` script over it. */
const runBoundaries = (id: string, files: Files) => {
  for (const [path, content] of Object.entries(files)) stageFile(`${NS}/${id}/${path}`, content);
  return runNode([
    "scripts/boundaries.ts",
    "--root",
    join(projectRoot, "test/gates/.scratch", NS, id),
  ]);
};

const manifest = (name: string, dependencies: string[] = []): string =>
  JSON.stringify({
    name,
    version: "0.1.0",
    dependencies: Object.fromEntries(dependencies.map((dep) => [dep, "workspace:*"])),
  });

const src = (pkg: string, path: string): string => `packages/${pkg}/src/${path}`;
const EXPORT = "export const value = 1;\n";
const importing = (specifier: string): string =>
  `import { value } from "${specifier}";\nexport const result = value;\n`;

type LayerCase = {
  rule: string;
  from: string;
  to: string;
  specifier: string;
};

// Every forbidden layer direction of REQ-GATE-05.
const forbiddenLayers: LayerCase[] = [
  {
    rule: "layer-domain-isolated",
    from: "domain/a.ts",
    to: "adapters/outbound/db.ts",
    specifier: "../adapters/outbound/db.ts",
  },
  {
    rule: "layer-domain-isolated",
    from: "domain/a.ts",
    to: "application/use-case.ts",
    specifier: "../application/use-case.ts",
  },
  {
    rule: "layer-domain-isolated",
    from: "domain/a.ts",
    to: "bootstrap/wire.ts",
    specifier: "../bootstrap/wire.ts",
  },
  {
    rule: "layer-application-no-shell",
    from: "application/a.ts",
    to: "adapters/inbound/http.ts",
    specifier: "../adapters/inbound/http.ts",
  },
  {
    rule: "layer-application-no-shell",
    from: "application/a.ts",
    to: "tui/view.ts",
    specifier: "../tui/view.ts",
  },
  {
    rule: "layer-application-no-shell",
    from: "application/a.ts",
    to: "bootstrap/wire.ts",
    specifier: "../bootstrap/wire.ts",
  },
  {
    rule: "layer-ui-no-outbound-or-bootstrap",
    from: "tui/view.ts",
    to: "bootstrap/wire.ts",
    specifier: "../bootstrap/wire.ts",
  },
  {
    rule: "layer-ui-no-outbound-or-bootstrap",
    from: "tui/view.ts",
    to: "adapters/outbound/db.ts",
    specifier: "../adapters/outbound/db.ts",
  },
  {
    rule: "layer-ui-no-outbound-or-bootstrap",
    from: "adapters/inbound/http.ts",
    to: "adapters/outbound/db.ts",
    specifier: "../outbound/db.ts",
  },
  {
    rule: "layer-ui-no-outbound-or-bootstrap",
    from: "adapters/inbound/http.ts",
    to: "bootstrap/wire.ts",
    specifier: "../../bootstrap/wire.ts",
  },
];

// Directions the layer rules must leave alone.
const allowedLayers: LayerCase[] = [
  { rule: "", from: "application/a.ts", to: "domain/rules.ts", specifier: "../domain/rules.ts" },
  { rule: "", from: "domain/a.ts", to: "domain/rules.ts", specifier: "./rules.ts" },
  {
    rule: "",
    from: "adapters/outbound/db.ts",
    to: "domain/rules.ts",
    specifier: "../../domain/rules.ts",
  },
  {
    rule: "",
    from: "adapters/inbound/http.ts",
    to: "application/use-case.ts",
    specifier: "../../application/use-case.ts",
  },
  {
    rule: "",
    from: "tui/view.ts",
    to: "application/use-case.ts",
    specifier: "../application/use-case.ts",
  },
  {
    rule: "",
    from: "bootstrap/wire.ts",
    to: "adapters/outbound/db.ts",
    specifier: "../adapters/outbound/db.ts",
  },
  {
    rule: "",
    from: "bootstrap/wire.ts",
    to: "adapters/inbound/http.ts",
    specifier: "../adapters/inbound/http.ts",
  },
];

describe("quality gates: layer boundaries", () => {
  test.each(forbiddenLayers)(
    "REQ-GATE-05 $from importing $to fails naming the importer, the imported module and the rule",
    ({ rule, from, to, specifier }, index) => {
      const result = runBoundaries(`layer-bad-${index}`, {
        "packages/p/package.json": manifest("@modular-cli/p"),
        [src("p", from)]: importing(specifier),
        [src("p", to)]: EXPORT,
      });
      expect(result.status).not.toBe(0);
      expect(result.output).toContain(src("p", from));
      expect(result.output).toContain(src("p", to));
      expect(result.output).toContain(rule);
    },
  );

  test.each(allowedLayers)(
    "REQ-GATE-05 $from importing $to is not reported",
    ({ from, to, specifier }, index) => {
      const result = runBoundaries(`layer-ok-${index}`, {
        "packages/p/package.json": manifest("@modular-cli/p"),
        [src("p", from)]: importing(specifier),
        [src("p", to)]: EXPORT,
      });
      expect(result.output).not.toContain("error ");
      expect(result.status).toBe(0);
    },
  );
});

describe("quality gates: layer boundaries see every import syntax", () => {
  const target = "../adapters/outbound/db.ts";
  const variants: Array<{ title: string; file: string; source: string }> = [
    {
      title: "import type",
      file: "domain/a.ts",
      source: `import type { value } from "${target}";\nexport type T = typeof value;\n`,
    },
    { title: "re-export", file: "domain/a.ts", source: `export { value } from "${target}";\n` },
    { title: "export *", file: "domain/a.ts", source: `export * from "${target}";\n` },
    {
      title: "dynamic import",
      file: "domain/a.ts",
      source: `export const load = () => import("${target}");\n`,
    },
    {
      title: "side-effect import",
      file: "domain/a.ts",
      source: `import "${target}";\nexport {};\n`,
    },
    {
      title: "tsx file",
      file: "domain/a.tsx",
      source: `import { value } from "${target}";\nexport const el = <span>{value}</span>;\n`,
    },
  ];

  test.each(variants)("REQ-GATE-05 $title is detected", ({ file, source }, index) => {
    const result = runBoundaries(`syntax-${index}`, {
      "packages/p/package.json": manifest("@modular-cli/p"),
      [src("p", file)]: source,
      [src("p", "adapters/outbound/db.ts")]: EXPORT,
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("layer-domain-isolated");
    expect(result.output).toContain(src("p", file));
  });
});

type PackageCase = {
  title: string;
  pkg: string;
  name: string;
  file: string;
  specifier: string;
  allowed: string;
};

// Every forbidden package direction of REQ-GATE-06, expressed as a source import.
const forbiddenImports: PackageCase[] = [
  {
    title: "module imports the engine",
    pkg: "modules/addon-manager",
    name: "@modular-cli/addon-manager",
    file: "application/install.ts",
    specifier: "@modular-cli/engine",
    allowed: "module-api, sdk, tui-components",
  },
  {
    title: "addon imports the module API",
    pkg: "addon-skills",
    name: "@modular-cli/addon-skills",
    file: "application/run.ts",
    specifier: "@modular-cli/module-api",
    allowed: "sdk, tui-components",
  },
  {
    title: "addon imports the engine",
    pkg: "addon-skills",
    name: "@modular-cli/addon-skills",
    file: "application/run.ts",
    specifier: "@modular-cli/engine",
    allowed: "sdk, tui-components",
  },
  {
    title: "sdk imports another @modular-cli package",
    pkg: "sdk",
    name: "@modular-cli/sdk",
    file: "domain/errors.ts",
    specifier: "@modular-cli/tui-components",
    allowed: "nothing",
  },
  {
    title: "tui-components imports the module API",
    pkg: "tui-components",
    name: "@modular-cli/tui-components",
    file: "tui/theme.ts",
    specifier: "@modular-cli/module-api",
    allowed: "sdk",
  },
  {
    title: "acp-kit imports ui-core",
    pkg: "acp-kit",
    name: "@modular-cli/acp-kit",
    file: "tui/view.ts",
    specifier: "@modular-cli/ui-core",
    allowed: "sdk, tui-components",
  },
  {
    title: "module-api imports the engine",
    pkg: "module-api",
    name: "@modular-cli/module-api",
    file: "index.ts",
    specifier: "@modular-cli/engine",
    allowed: "sdk",
  },
  {
    title: "engine imports the cli",
    pkg: "engine",
    name: "@modular-cli/engine",
    file: "application/boot.ts",
    specifier: "@modular-cli/cli",
    allowed: "sdk, module-api",
  },
  {
    title: "engine imports a module",
    pkg: "engine",
    name: "@modular-cli/engine",
    file: "application/boot.ts",
    specifier: "@modular-cli/addon-manager",
    allowed: "sdk, module-api",
  },
  {
    title: "engine imports tui-components",
    pkg: "engine",
    name: "@modular-cli/engine",
    file: "application/boot.ts",
    specifier: "@modular-cli/tui-components",
    allowed: "sdk, module-api",
  },
];

// Allowed package directions.
const allowedImports: PackageCase[] = [
  {
    title: "module imports module-api",
    pkg: "modules/addon-manager",
    name: "@modular-cli/addon-manager",
    file: "application/install.ts",
    specifier: "@modular-cli/module-api",
    allowed: "",
  },
  {
    title: "addon imports sdk",
    pkg: "addon-skills",
    name: "@modular-cli/addon-skills",
    file: "application/run.ts",
    specifier: "@modular-cli/sdk",
    allowed: "",
  },
  {
    title: "engine imports module-api",
    pkg: "engine",
    name: "@modular-cli/engine",
    file: "application/boot.ts",
    specifier: "@modular-cli/module-api",
    allowed: "",
  },
  {
    title: "cli imports the engine and a module",
    pkg: "cli",
    name: "@modular-cli/cli",
    file: "bootstrap/wire.ts",
    specifier: "@modular-cli/engine",
    allowed: "",
  },
];

describe("quality gates: package boundaries", () => {
  test.each(forbiddenImports)(
    "REQ-GATE-06 $title: fails naming the package, the forbidden dependency and the allowed set",
    ({ pkg, name, file, specifier, allowed }, index) => {
      const result = runBoundaries(`pkg-import-${index}`, {
        [`packages/${pkg}/package.json`]: manifest(name),
        [src(pkg, file)]: importing(specifier),
      });
      expect(result.status).not.toBe(0);
      expect(result.output).toContain(name);
      expect(result.output).toContain(specifier);
      expect(result.output).toContain(allowed);
    },
  );

  test.each(allowedImports)(
    "REQ-GATE-06 $title: not reported",
    ({ pkg, name, file, specifier }, index) => {
      const result = runBoundaries(`pkg-ok-${index}`, {
        [`packages/${pkg}/package.json`]: manifest(name, [specifier]),
        [src(pkg, file)]: importing(specifier),
      });
      expect(result.output).not.toContain("error ");
      expect(result.status).toBe(0);
    },
  );

  test("REQ-GATE-06 a forbidden dependency declared in package.json fails before any import exists", () => {
    const result = runBoundaries("pkg-manifest", {
      "packages/addon-skills/package.json": manifest("@modular-cli/addon-skills", [
        "@modular-cli/module-api",
      ]),
      "packages/addon-skills/src/index.ts": "export {};\n",
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("packages/addon-skills/package.json");
    expect(result.output).toContain("@modular-cli/module-api");
  });

  test("REQ-VIS-02 an addon declaring ui-core fails: tui-components is its only UI dependency", () => {
    const result = runBoundaries("pkg-manifest-ui-core", {
      "packages/addon-skills/package.json": manifest("@modular-cli/addon-skills", [
        "@modular-cli/ui-core",
      ]),
      "packages/addon-skills/src/index.ts": "export {};\n",
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("packages/addon-skills/package.json");
    expect(result.output).toContain("@modular-cli/ui-core");
  });

  test("REQ-GATE-06 a forbidden peer or dev dependency declared in package.json also fails", () => {
    const result = runBoundaries("pkg-manifest-dev", {
      "packages/sdk/package.json": JSON.stringify({
        name: "@modular-cli/sdk",
        version: "0.1.0",
        devDependencies: { "@modular-cli/tui-components": "workspace:*" },
      }),
      "packages/sdk/src/index.ts": "export {};\n",
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("@modular-cli/tui-components");
  });
});

describe("quality gates: clock reads that oxlint cannot express", () => {
  const root = (id: string) => join(projectRoot, "test/gates/.scratch", NS, id);
  const check = (id: string, fixture: string, target: string) => {
    stageFile(`${NS}/${id}/packages/p/package.json`, manifest("@modular-cli/p"));
    const file = stageFixture(fixture, `${NS}/${id}/packages/p/${target}`);
    return { file, result: runNode(["scripts/boundaries.ts", "--root", root(id)]) };
  };

  test.each([
    ["domain", "src/domain/clock.ts"],
    ["state", "src/tui/menu.state.ts"],
  ])("REQ-GATE-07 argument-less new Date() in a %s file fails naming the file", (id, target) => {
    const { file, result } = check(`new-date-${id}`, "purity-new-date.ts", target);
    expect(result.status).not.toBe(0);
    expect(result.output).toContain(file.replace(/^test\/gates\/\.scratch\/[^/]+\/[^/]+\//, ""));
    expect(result.output).toContain("new Date()");
  });

  test("REQ-GATE-07 new Date(epochMs), strings and comments are not reported", () => {
    const { result } = check("new-date-benign", "purity-new-date-benign.ts", "src/domain/clock.ts");
    expect(result.output).not.toContain("error ");
    expect(result.status).toBe(0);
  });

  test("REQ-GATE-07 argument-less new Date() is allowed in the imperative shell", () => {
    const { result } = check(
      "new-date-shell",
      "purity-new-date.ts",
      "src/adapters/outbound/clock.ts",
    );
    expect(result.output).not.toContain("error ");
    expect(result.status).toBe(0);
  });
});

describe("quality gates: processes start only through the port", () => {
  const spawning = (specifier: string): string =>
    `import { spawn } from "${specifier}";\nexport const run = spawn;\n`;

  test.each([
    ["an addon", "addon-devin", "@modular-cli/addon-devin", "node:child_process"],
    ["an addon (bare specifier)", "addon-devin", "@modular-cli/addon-devin", "child_process"],
    ["acp-kit", "acp-kit", "@modular-cli/acp-kit", "node:child_process"],
  ])(
    "REQ-GATE-21 %s importing child_process fails naming the file and the process port",
    (_t, pkg, name, specifier) => {
      const result = runBoundaries(`spawn-${pkg}-${specifier.replace(/\W/g, "")}`, {
        [`packages/${pkg}/package.json`]: manifest(name),
        [src(pkg, "adapters/outbound/run.ts")]: spawning(specifier),
      });
      expect(result.status).not.toBe(0);
      expect(result.output).toContain("addons-spawn-through-port");
      expect(result.output).toContain(src(pkg, "adapters/outbound/run.ts"));
      expect(result.output).toContain("process port");
    },
  );

  test.each([
    ["engine", "engine", "@modular-cli/engine"],
    ["cli", "cli", "@modular-cli/cli"],
  ])("REQ-GATE-21 the Host (%s) may import child_process", (_t, pkg, name) => {
    const result = runBoundaries(`spawn-host-${pkg}`, {
      [`packages/${pkg}/package.json`]: manifest(name),
      [src(pkg, "adapters/outbound/run.ts")]: spawning("node:child_process"),
    });
    expect(result.output).not.toContain("addons-spawn-through-port");
    expect(result.status).toBe(0);
  });
});
