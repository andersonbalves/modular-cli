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
  {
    rule: "layer-tui-lazy",
    from: "bootstrap/wire.ts",
    to: "tui/launch.ts",
    specifier: "../tui/launch.ts",
  },
  {
    rule: "layer-tui-lazy",
    from: "adapters/inbound/cmd.ts",
    to: "tui/launch.ts",
    specifier: "../../tui/launch.ts",
  },
  {
    rule: "layer-tui-lazy",
    from: "adapters/outbound/out.ts",
    to: "tui/launch.ts",
    specifier: "../../tui/launch.ts",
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

describe("quality gates: tui/ is reachable only lazily", () => {
  test("REQ-CMD-10 a dynamic import() of tui/ from bootstrap/ is allowed", () => {
    const result = runBoundaries("tui-lazy-ok", {
      "packages/p/package.json": manifest("@modular-cli/p"),
      [src("p", "bootstrap/wire.ts")]: `export const open = () => import("../tui/launch.ts");\n`,
      [src("p", "tui/launch.ts")]: EXPORT,
    });
    expect(result.output).not.toContain("error ");
    expect(result.status).toBe(0);
  });

  test("REQ-CMD-10 a type-only import of tui/ from bootstrap/ is also a static import and fails", () => {
    const result = runBoundaries("tui-lazy-type", {
      "packages/p/package.json": manifest("@modular-cli/p"),
      [src("p", "bootstrap/wire.ts")]:
        `import type { value } from "../tui/launch.ts";\nexport type T = typeof value;\n`,
      [src("p", "tui/launch.ts")]: EXPORT,
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("layer-tui-lazy");
  });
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
    allowed: "ui-core",
  },
  {
    title: "tui-components imports the module API",
    pkg: "tui-components",
    name: "@modular-cli/tui-components",
    file: "tui/theme.ts",
    specifier: "@modular-cli/module-api",
    allowed: "sdk, ui-core",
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
  {
    title: "ui-core imports the sdk",
    pkg: "ui-core",
    name: "@modular-cli/ui-core",
    file: "domain/status.ts",
    specifier: "@modular-cli/sdk",
    allowed: "nothing",
  },
  {
    title: "engine imports ui-core",
    pkg: "engine",
    name: "@modular-cli/engine",
    file: "application/boot.ts",
    specifier: "@modular-cli/ui-core",
    allowed: "sdk, module-api",
  },
  {
    title: "module imports ui-core",
    pkg: "modules/addon-manager",
    name: "@modular-cli/addon-manager",
    file: "application/install.ts",
    specifier: "@modular-cli/ui-core",
    allowed: "module-api, sdk, tui-components",
  },
  {
    title: "addon imports ui-core",
    pkg: "addon-skills",
    name: "@modular-cli/addon-skills",
    file: "application/run.ts",
    specifier: "@modular-cli/ui-core",
    allowed: "sdk, tui-components",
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
    title: "tui-components imports ui-core",
    pkg: "tui-components",
    name: "@modular-cli/tui-components",
    file: "domain/theme.ts",
    specifier: "@modular-cli/ui-core",
    allowed: "",
  },
  {
    title: "sdk imports ui-core (the testing entry renders blocks with it)",
    pkg: "sdk",
    name: "@modular-cli/sdk",
    file: "testing/render-blocks.ts",
    specifier: "@modular-cli/ui-core",
    allowed: "",
  },
  {
    title: "cli imports ui-core",
    pkg: "cli",
    name: "@modular-cli/cli",
    file: "bootstrap/wire.ts",
    specifier: "@modular-cli/ui-core",
    allowed: "",
  },
  {
    title: "sdk imports ui-core (the testing entry renders blocks with it)",
    pkg: "sdk",
    name: "@modular-cli/sdk",
    file: "testing/render-blocks.ts",
    specifier: "@modular-cli/ui-core",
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

describe("quality gates: ui-core stays pure", () => {
  test.each(["node:path", "node:util", "path"])(
    "REQ-VIS-01 ui-core importing %s fails naming the file and the module",
    (specifier) => {
      const result = runBoundaries(`ui-core-node-${specifier.replace(/\W/g, "-")}`, {
        "packages/ui-core/package.json": manifest("@modular-cli/ui-core"),
        [src("ui-core", "domain/paths.ts")]:
          `import { sep } from "${specifier}";\nexport const s = sep;\n`,
      });
      expect(result.status).not.toBe(0);
      expect(result.output).toContain("ui-core-pure");
      expect(result.output).toContain("packages/ui-core/src/domain/paths.ts");
    },
  );

  test("REQ-VIS-01 ui-core declaring any dependency fails", () => {
    const result = runBoundaries("ui-core-deps", {
      "packages/ui-core/package.json": JSON.stringify({
        name: "@modular-cli/ui-core",
        version: "0.1.0",
        dependencies: { react: "19.3.1" },
        peerDependencies: { ink: "^8.0.0" },
      }),
      [src("ui-core", "index.ts")]: EXPORT,
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("ui-core-pure");
    expect(result.output).toContain("react");
    expect(result.output).toContain("ink");
  });

  test("REQ-VIS-01 a ui-core with relative imports only passes", () => {
    const result = runBoundaries("ui-core-ok", {
      "packages/ui-core/package.json": manifest("@modular-cli/ui-core"),
      [src("ui-core", "domain/a.ts")]: EXPORT,
      [src("ui-core", "index.ts")]: `export { value } from "./domain/a.ts";\n`,
    });
    expect(result.output).not.toContain("error ");
    expect(result.status).toBe(0);
  });
});

describe("quality gates: literal colors outside the palette definitions", () => {
  const run = (id: string, path: string, source: string) =>
    runBoundaries(`color-${id}`, {
      "packages/ui-core/package.json": manifest("@modular-cli/ui-core"),
      "packages/cli/package.json": manifest("@modular-cli/cli"),
      [path]: source,
    });

  test.each([
    ["hex", `export const c = "#ff8800";\n`],
    ["short hex", `export const c = '#f80';\n`],
    ["rgb", "export const c = `rgb(255, 0, 0)`;\n"],
    ["ansi sgr", `export const c = "\\u001b[31mred";\n`],
    ["ink prop", `export const el = <Text color="red">x</Text>;\n`],
  ])("REQ-VIS-04 a %s literal in ui-core fails naming the file", (id, source) => {
    const result = run(id.replace(/\W/g, "-"), src("ui-core", "domain/status/paint.tsx"), source);
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("color-literal");
    expect(result.output).toContain("packages/ui-core/src/domain/status/paint.tsx");
  });

  test("REQ-VIS-04 a literal color in the Host renderer fails", () => {
    const result = run(
      "host",
      src("cli", "domain/render-blocks.ts"),
      `export const c = "#00ff00";\n`,
    );
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("color-literal");
    expect(result.output).toContain("packages/cli/src/domain/render-blocks.ts");
  });

  test("REQ-VIS-04 the palette definitions may hold colors; tests and comments are ignored", () => {
    const result = runBoundaries("color-allowed", {
      "packages/ui-core/package.json": manifest("@modular-cli/ui-core"),
      [src("ui-core", "domain/theme/palettes.ts")]: `export const dark = { color: "#112233" };\n`,
      [src("ui-core", "domain/status/paint.test.ts")]: `export const c = "#ff0000";\n`,
      [src("ui-core", "domain/status/doc.ts")]:
        `// the old color was #ff0000\nexport const c = 1;\n`,
    });
    expect(result.output).not.toContain("error ");
    expect(result.status).toBe(0);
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
    ["agent-client", "agent-client", "@modular-cli/agent-client", "node:child_process"],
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
