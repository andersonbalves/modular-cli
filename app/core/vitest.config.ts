import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "vitest/config";
import { coverage } from "./vitest.coverage.ts";

const root = import.meta.dirname;

/** Workspace packages: `packages/*` and `packages/modules/*` that have a package.json. */
const workspacePackages = ["packages", "packages/modules"].flatMap((parent) =>
  readdirSync(join(root, parent), { withFileTypes: true })
    .filter(
      (entry) => entry.isDirectory() && existsSync(join(root, parent, entry.name, "package.json")),
    )
    .map((entry) => {
      const dir = join(root, parent, entry.name);
      const { name } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as {
        name: string;
      };
      return { name, dir };
    }),
);

// Tests of one package import its siblings from source, so they never depend on a prior build.
const alias = Object.fromEntries(
  workspacePackages.map(({ name, dir }) => [name, join(dir, "src", "index.ts")]),
);

export default defineConfig({
  test: {
    passWithNoTests: true,
    globalSetup: ["./test/global-setup.ts"],
    coverage,
    projects: [
      {
        test: {
          name: "gates",
          include: ["test/**/*.test.ts"],
          exclude: ["**/node_modules/**", "test/gates/.scratch/**"],
        },
      },
      {
        // Opt-in development tools; they import the built engine, as `global-setup` leaves it.
        extends: true as const,
        test: { name: "experimental", root: join(root, "experimental") },
      },
      ...workspacePackages.map(({ name, dir }) => ({
        extends: true as const,
        resolve: { alias },
        test: { name, root: dir },
      })),
    ],
  },
});
