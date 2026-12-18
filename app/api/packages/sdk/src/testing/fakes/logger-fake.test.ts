import { describe, expect, test } from "vitest";
import { createLoggerFake, type LogCapture } from "./logger-fake.js";

describe("REQ-TKIT logger fake", () => {
  test("captures every level, and only critical as durable", async () => {
    const captures: LogCapture[] = [];
    const logger = createLoggerFake(captures);
    logger.debug("d");
    logger.info("i", { a: 1 });
    logger.warn("w");
    logger.error("e");
    expect((await logger.critical("c")).isOk()).toBe(true);
    expect(captures.map((c) => [c.level, c.delivery, c.message])).toEqual([
      ["debug", "fire-and-forget", "d"],
      ["info", "fire-and-forget", "i"],
      ["warn", "fire-and-forget", "w"],
      ["error", "fire-and-forget", "e"],
      ["critical", "durable", "c"],
    ]);
    expect(captures[1]?.metadata).toEqual({ a: 1 });
    expect(captures[0]).not.toHaveProperty("metadata");
  });
});
