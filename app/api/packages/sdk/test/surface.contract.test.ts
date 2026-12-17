import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { declarationsOf, emitDeclarations, runtimeExportNames } from "../../../test/surface.ts";

const packageRoot = join(import.meta.dirname, "..");
const snapshots = join(import.meta.dirname, "__surface__");

describe("D11 export surface snapshot", () => {
  let emitted: ReturnType<typeof emitDeclarations>;
  beforeAll(() => {
    emitted = emitDeclarations(packageRoot);
  });
  afterAll(() => emitted.dispose());

  test("@modular-cli/sdk declarations", async () => {
    await expect(declarationsOf(emitted.dir, "index.d.ts")).toMatchFileSnapshot(
      join(snapshots, "main.d.ts.txt"),
    );
  });

  test("@modular-cli/sdk runtime exports", async () => {
    const names = await runtimeExportNames(() => import("@modular-cli/sdk"));
    await expect(names.join("\n")).toMatchFileSnapshot(join(snapshots, "main.runtime.txt"));
  });

  test("@modular-cli/sdk/testing declarations", async () => {
    await expect(declarationsOf(emitted.dir, "testing.d.ts")).toMatchFileSnapshot(
      join(snapshots, "testing.d.ts.txt"),
    );
  });

  test("@modular-cli/sdk/testing runtime exports", async () => {
    const names = await runtimeExportNames(() => import("@modular-cli/sdk/testing"));
    await expect(names.join("\n")).toMatchFileSnapshot(join(snapshots, "testing.runtime.txt"));
  });

  test("REQ-PORT-01 no installed-addon list, trusted-registry or install-policy type is exported", async () => {
    const declarations = declarationsOf(emitted.dir, "index.d.ts");
    const declared = [
      ...declarations.matchAll(
        /export (?:declare )?(?:const|function|type|interface|class|enum) (\w+)/g,
      ),
    ].map((match) => match[1] ?? "");
    const reExported = [...declarations.matchAll(/export (?:type )?\{([^}]*)\}/g)].flatMap(
      (match) =>
        (match[1] ?? "").split(",").map(
          (name) =>
            name
              .trim()
              .split(/\s+as\s+/)
              .pop() ?? "",
        ),
    );
    const names = [
      ...declared,
      ...reExported,
      ...(await runtimeExportNames(() => import("@modular-cli/sdk"))),
    ];
    expect(names.length).toBeGreaterThan(20);
    expect(
      names.filter((name) => /installed|trusted|registr|installpolicy|trustpolicy/i.test(name)),
    ).toEqual([]);
  });
});
