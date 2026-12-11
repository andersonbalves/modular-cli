import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "tui-components",
    include: ["src/**/*.test.{ts,tsx}", "test/**/*.test.{ts,tsx}"],
    globalSetup: ["./test/build-sdk-setup.ts"],
  },
});
