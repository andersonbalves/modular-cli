import { describe, expect, test, vi } from "vitest";
import type { Recorder } from "./recorder.js";
import { createStderrLogger } from "./stderr-logger.js";

const scope = { addonId: "a", trustTier: "community" } as const;
const setup = (verbose: boolean) => {
  const log = vi.fn();
  const write = vi.fn();
  const logger = createStderrLogger({
    scope,
    verbose,
    write,
    recorder: { log } as unknown as Recorder,
    secretValues: ["s3cret"],
  });
  return { logger, log, write };
};

describe("REQ-EXEC-03 stderr logger", () => {
  test("records every level but stays quiet without --verbose", async () => {
    const { logger, log, write } = setup(false);
    logger.debug("d");
    logger.info("i");
    logger.warn("w");
    logger.error("e");
    expect((await logger.critical("c")).isOk()).toBe(true);
    expect(log.mock.calls.map((call) => call[0].level)).toEqual([
      "debug",
      "info",
      "warn",
      "error",
      "critical",
    ]);
    expect(write).not.toHaveBeenCalled();
  });

  test("writes redacted messages and metadata with --verbose", () => {
    const { logger, write, log } = setup(true);
    logger.info("token s3cret", { key: "s3cret", big: 1n });
    logger.info("plain");
    expect(write.mock.calls[0]?.[0]).not.toContain("s3cret");
    expect(write.mock.calls[0]?.[0]).toContain('"big":"1"');
    expect(log.mock.calls[0]?.[0].message).not.toContain("s3cret");
    expect(write.mock.calls[1]?.[0]).toBe("[info] a: plain\n");
  });
});
