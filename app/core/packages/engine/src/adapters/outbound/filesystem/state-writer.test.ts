import { describe, expect, test, vi } from "vitest";
import { encodeCache } from "../../../domain/discovery/cache-entry.js";
import { encodeState } from "../../../domain/home/decode-state.js";
import { writeAddonState, writeManifestCache } from "./state-writer.js";

const atomic = vi.hoisted(() => ({ writeFileAtomic: vi.fn() }));
vi.mock("./atomic-write.js", () => atomic);

describe("REQ-INST-08 state writer", () => {
  test("writes state and cache atomically with their encodings", async () => {
    await writeAddonState("/a", {});
    expect(atomic.writeFileAtomic).toHaveBeenLastCalledWith("/a", encodeState({}), { mode: 0o644 });
    const cache = { schemaVersion: 1, cliVersion: "1", entries: {} } as const;
    await writeManifestCache("/c", cache);
    expect(atomic.writeFileAtomic).toHaveBeenLastCalledWith("/c", encodeCache(cache), {
      mode: 0o644,
    });
  });
});
