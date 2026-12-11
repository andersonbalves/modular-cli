import { defineConfig } from "vitest/config";
import { coverage } from "./vitest.coverage.ts";

export default defineConfig({
  test: {
    passWithNoTests: true,
    coverage,
    projects: [
      {
        test: {
          name: "gates",
          include: ["test/**/*.test.ts"],
          exclude: ["**/node_modules/**", "test/gates/.scratch/**"],
        },
      },
      "packages/*",
      "packages/modules/*",
      "!packages/modules/*.md",
    ],
  },
});
