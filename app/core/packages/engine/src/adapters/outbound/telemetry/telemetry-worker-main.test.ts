import { describe, expect, test, vi } from "vitest";
import { homePathsOf } from "../../../domain/home/cli-home-layout.js";
import { telemetryWorkerMain } from "./telemetry-worker-main.js";

const worker = vi.hoisted(() => ({ runTelemetryWorker: vi.fn() }));
vi.mock("./telemetry-worker.js", () => worker);

describe("REQ-TEL worker process body", () => {
  test("runs the worker over the outbox of the given home", async () => {
    worker.runTelemetryWorker.mockResolvedValue({ sent: 1 });
    expect(await telemetryWorkerMain(["/h", "http://c"])).toEqual({ sent: 1 });
    expect(worker.runTelemetryWorker).toHaveBeenCalledWith(
      expect.objectContaining({ outboxDir: homePathsOf("/h").outboxDir, endpoint: "http://c" }),
    );
  });

  test("never throws: a bad invocation or a failure just ends", async () => {
    worker.runTelemetryWorker.mockClear();
    expect(await telemetryWorkerMain(["/h"])).toBeUndefined();
    expect(worker.runTelemetryWorker).not.toHaveBeenCalled();
    worker.runTelemetryWorker.mockRejectedValue(new Error("x"));
    expect(await telemetryWorkerMain(["/h", "e"])).toBeUndefined();
  });
});
