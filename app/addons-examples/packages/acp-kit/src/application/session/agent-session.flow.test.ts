import { createTestContext } from "@modular-cli/sdk/testing";
import { describe, expect, test } from "vitest";
import { startAgent } from "./agent-session.flow.js";

describe("startAgent", () => {
  test("an executable the host cannot find stops before any protocol traffic", async () => {
    const result = await startAgent(
      createTestContext(),
      {
        agentName: "Devin",
        executable: "devin",
        args: ["acp"],
        cwd: "/work",
        client: { name: "modular-cli", version: "0" },
      },
      {
        onOpened: () => undefined,
        onUpdate: () => undefined,
        onPermission: () => Promise.resolve({ outcome: { outcome: "cancelled" } }),
        onExit: () => undefined,
      },
    );
    expect(result._unsafeUnwrapErr().code).toBe("EXECUTABLE_NOT_FOUND");
  });
});
