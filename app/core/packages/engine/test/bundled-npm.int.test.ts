import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddonContext } from "@modular-cli/sdk";
import { expect, test } from "vitest";
import { createDeferredProviders } from "../src/bootstrap/deferred-providers.js";
import { createFsCliHome } from "../src/adapters/outbound/filesystem/fs-cli-home.js";
import { homePathsOf } from "../src/domain/home/cli-home-layout.js";
import { testPolicy } from "../src/domain/policy/policy-fixtures.js";
import type { BootResult } from "../src/application/boot/boot.flow.js";
import { buildModuleContext } from "../src/application/admin-reads/build-module-context.js";

test("REQ-INST-13 installed module context invokes the injected bundled npm", async () => {
  const root = await mkdtemp(join(tmpdir(), "bundled-npm-"));
  try {
    const paths = homePathsOf(root);
    const marker = join(root, "npm-called");
    const npmCli = join(root, "npm-cli.cjs");
    await writeFile(
      npmCli,
      `require('node:fs').writeFileSync(${JSON.stringify(marker)}, JSON.stringify(process.argv.slice(2))); process.stdout.write('[]')`,
    );
    const home = createFsCliHome(paths, { now: () => 1 });
    const boot = {
      sources: [],
      installedViews: [],
      policy: testPolicy,
      cliVersion: "0.1.0",
      paths,
      settings: {},
      addonSections: {},
      secrets: {},
    } as unknown as BootResult;
    const context = buildModuleContext({} as AddonContext, "addon-manager", boot, {
      ownerId: "test",
      home,
      providers: createDeferredProviders({ npmCommand: { node: process.execPath, cli: npmCli } }),
      filesystemSafe: async () => true,
    });
    const result = await context.addons.prepareInstall({ spec: "@community/example" });
    expect(result.isErr()).toBe(true); // Fixture publishes no versions; the view call must still run.
    const args = JSON.parse(await readFile(marker, "utf8")) as string[];
    expect(args.some((arg) => arg.startsWith("@community/example@"))).toBe(true);
    expect(args).toContain("view");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
