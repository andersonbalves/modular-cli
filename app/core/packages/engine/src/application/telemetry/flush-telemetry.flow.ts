import { outboxFileName, planOutboxWrite } from "../../domain/telemetry/outbox-bound.js";
import {
  metaRecord,
  recordsOf,
  toJsonl,
  type ResourceInfo,
} from "../../domain/telemetry/outbox-record.js";
import type { Policy } from "../../domain/policy/policy.js";
import { sanitizeRecordedData } from "../../domain/telemetry/sanitize-records.js";
import {
  decideSampling,
  hasRecords,
  selectRecords,
} from "../../domain/telemetry/select-records.js";
import type { Recorder } from "../../adapters/outbound/telemetry/recorder.js";
import type { ClockPort, OutboxPort, TelemetryWorkerPort } from "../../ports.js";

export interface FlushTelemetryDeps {
  readonly recorder: Recorder;
  readonly clock: ClockPort;
  readonly outbox: OutboxPort;
  readonly worker: TelemetryWorkerPort;
  /** Writes text to stderr (`--debug-telemetry`). */
  readonly writeStderr: (text: string) => void;
  /** The user's home directory, replaced by `~` in persisted text. */
  readonly homeDir: string;
  readonly pid: number;
  readonly resource: Omit<ResourceInfo, "serviceVersion">;
}

export interface FlushInput {
  readonly cliVersion: string;
  /** `--debug-telemetry`: print the records as they would be persisted (REQ-TEL-08). */
  readonly debug: boolean;
  /** `cli.telemetry.enabled` from `config.yaml`. */
  readonly usageEnabled: boolean;
  readonly telemetry: Policy["telemetry"];
}

export type FlushResult =
  | { readonly kind: "nothing" }
  | { readonly kind: "written"; readonly file: string; readonly droppedFiles: number }
  /** Telemetry is lost for this run; shown only with `--verbose`. The command's outcome is unchanged. */
  | { readonly kind: "failed"; readonly warning: string };

/** Room for the `droppedFiles` digits, which are only known after the size bound is planned. */
const META_SLACK_BYTES = 24;

/**
 * End-of-execution pipeline (flush-telemetry.flow.mmd): sample, filter by opt-out and audit, sanitize, serialize,
 * enforce the size bound and write one outbox file atomically. No network I/O. Never rejects:
 * telemetry cannot change a command's outcome.
 */
export const flushTelemetry = async (
  deps: FlushTelemetryDeps,
  input: FlushInput,
): Promise<FlushResult> => {
  try {
    const sampled = decideSampling(input.telemetry.sampleRate, deps.recorder.sampleUnit());
    const selected = selectRecords(deps.recorder.snapshot(), {
      usageEnabled: input.usageEnabled,
      auditAlwaysOn: input.telemetry.auditAlwaysOn,
      sampled,
    });
    if (!hasRecords(selected)) return { kind: "nothing" };

    const clean = sanitizeRecordedData(selected, {
      homeDir: deps.homeDir,
      secretValues: deps.recorder.secretValues(),
    });
    const now = deps.clock.now();
    const resource: ResourceInfo = { ...deps.resource, serviceVersion: input.cliVersion };
    const body = recordsOf(clean, deps.recorder.traceId);
    const render = (droppedFiles: number): string =>
      toJsonl([metaRecord(resource, droppedFiles, now), ...body]);

    const listed = await deps.outbox.list();
    const existing = listed.isOk() ? listed.value : [];
    const plan = planOutboxWrite(
      existing,
      Buffer.byteLength(render(0)) + META_SLACK_BYTES,
      input.telemetry.outboxMaxBytes,
    );
    const content = render(plan.remove.length);
    if (input.debug) deps.writeStderr(content);
    for (const name of plan.remove) await deps.outbox.remove(name);
    if (!plan.write) {
      return {
        kind: "failed",
        warning: "Telemetria descartada: a execução é maior que o limite do outbox.",
      };
    }

    const file = outboxFileName(now, deps.pid);
    const written = await deps.outbox.write(file, content);
    if (written.isErr()) {
      return {
        kind: "failed",
        warning: "Telemetria descartada: não foi possível gravar no outbox.",
      };
    }
    // Fire and forget: the command never waits for the export (REQ-TEL-06).
    const worker = await deps.worker.ensureRunning(input.telemetry.endpoint);
    if (worker.isErr()) {
      return {
        kind: "failed",
        warning: "Telemetria gravada, mas o worker de exportação não pôde ser iniciado.",
      };
    }
    return { kind: "written", file, droppedFiles: plan.remove.length };
  } catch {
    return {
      kind: "failed",
      warning: "Telemetria descartada: falha inesperada ao gravar o outbox.",
    };
  }
};
