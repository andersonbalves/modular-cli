import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "agent-client",
    include: ["src/**/*.test.{ts,tsx}", "test/**/*.test.{ts,tsx}"],
    globalSetup: ["./test/build-deps-setup.ts"],
  },
});
