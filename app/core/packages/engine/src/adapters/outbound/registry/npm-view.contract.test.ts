import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  npmViewSelector,
  pickVersion,
  type NpmViewVersions,
} from "../../../domain/install/pick-version.js";

describe.skipIf(process.env["MODULAR_CLI_REGISTRY_TEST"] !== "1")(
  "npm view contract with Verdaccio",
  () => {
    test("returns versions and SDK peers for a range", () => {
      const dir = mkdtempSync(join(tmpdir(), "addon-versions-"));
      const name = `@modular-cli/fixture-versions-${Date.now()}-${process.pid}`;
      const registry = "http://localhost:48873/";
      const npmrc = new URL("../../../../../../.npmrc", import.meta.url).pathname;
      try {
        for (const [version, peer] of [
          ["1.0.0", "^0.1.0"],
          ["2.0.0", "^1.0.0"],
          ["3.0.0-beta.1", ">=0.1.1-beta.1 <0.2.0"],
          ["0.5.0", undefined],
        ]) {
          writeFileSync(
            join(dir, "package.json"),
            JSON.stringify({
              name,
              version,
              ...(peer === undefined ? {} : { peerDependencies: { "@modular-cli/sdk": peer } }),
            }),
          );
          execFileSync(
            "npm",
            [
              "publish",
              "--userconfig",
              npmrc,
              "--registry",
              registry,
              "--ignore-scripts",
              "--tag",
              "fixture",
            ],
            { cwd: dir, stdio: "pipe" },
          );
        }
        const output = execFileSync(
          "npm",
          [
            "view",
            `${name}@${npmViewSelector("*")}`,
            "version",
            "peerDependencies",
            "--json",
            "--registry",
            registry,
          ],
          { encoding: "utf8" },
        );
        const versions = JSON.parse(output) as NpmViewVersions;
        expect(Array.isArray(versions), output).toBe(true);
        expect(pickVersion(versions, "*", "0.1.3")._unsafeUnwrap().version).toBe("1.0.0");
        const query = (selector: string): unknown =>
          JSON.parse(
            execFileSync(
              "npm",
              [
                "view",
                `${name}@${selector}`,
                "version",
                "peerDependencies",
                "--json",
                "--registry",
                registry,
              ],
              { encoding: "utf8" },
            ),
          );
        expect(pickVersion(query("1.0.0"), "1.0.0", "0.1.3").isOk()).toBe(true);
        expect(pickVersion(query("0.5.0"), "0.5.0", "0.1.3").isErr()).toBe(true);
        expect(
          pickVersion(
            query(">=3.0.0-beta.1 <3.0.0"),
            ">=3.0.0-beta.1 <3.0.0",
            "0.1.1-beta.1",
          ).isOk(),
        ).toBe(true);
        execFileSync(
          "npm",
          [
            "dist-tag",
            "add",
            `${name}@1.0.0`,
            "preview",
            "--userconfig",
            npmrc,
            "--registry",
            registry,
          ],
          { stdio: "pipe" },
        );
        expect(pickVersion(query("preview"), "preview", "0.1.3")._unsafeUnwrap().version).toBe(
          "1.0.0",
        );
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }, 30000);
  },
);
