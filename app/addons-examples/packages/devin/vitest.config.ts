import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "@modular-cli/addon-devin",
    globalSetup: ["./test/build-kit-setup.ts"],
  },
});
