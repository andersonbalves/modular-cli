import { describe, expect, test, vi } from "vitest";
import { encodeSecrets, writeSecrets } from "./secrets-writer.js";

const atomic = vi.hoisted(() => ({ writeFileAtomic: vi.fn() }));
vi.mock("./atomic-write.js", () => atomic);

describe("REQ-CFG-04 secrets writer", () => {
  test("writes the versioned document readable by the owner only", async () => {
    await writeSecrets("/s", { a: { token: "t" } });
    expect(atomic.writeFileAtomic).toHaveBeenCalledWith(
      "/s",
      encodeSecrets({ a: { token: "t" } }),
      {
        mode: 0o600,
      },
    );
    expect(JSON.parse(encodeSecrets({}))).toEqual({ schemaVersion: 1, addons: {} });
  });
});
