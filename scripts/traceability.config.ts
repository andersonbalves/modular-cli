/**
 * Reviewed blocking rules of the traceability report (REQ-GATE-14). Empty `blocking` is report mode.
 * `prefix` matches the ID, or for `stale-link` the file that holds the link.
 */
import type { TraceabilityConfig } from "./traceability.ts";

export const traceabilityConfig: TraceabilityConfig = {
  // Reviewed installation pilot only; `[]` returns the whole report to advisory mode.
  blocking: [
    { rule: "missing-evidence", prefix: "REQ-INST-" },
    { rule: "duplicate-definition", prefix: "REQ-INST-" },
    { rule: "unknown-reference", prefix: "REQ-INST-" },
    { rule: "stale-link", prefix: "app/core/packages/engine/" },
  ],
  // Reviewed legacy findings: the example addon's own IDs have no spec, and some repository
  // tooling requirements are only verified by hand.
  baseline: [
    "unknown-reference REQ-HELLO-01",
    "unknown-reference REQ-HELLO-02",
    "unknown-reference REQ-HELLO-03",
    "unknown-reference REQ-HELLO-04",
    "unknown-reference REQ-HELLO-05",
    "unknown-reference REQ-HELLO-06",
    "unknown-reference REQ-HELLO-07",
    "missing-evidence REQ-DEV-01",
    "missing-evidence REQ-DEV-06",
    "missing-evidence REQ-DEV-07",
    "missing-evidence REQ-DEV-08",
    "missing-evidence REQ-DEV-09",
    "missing-evidence REQ-GATE-02",
    "missing-evidence REQ-GATE-03",
    "missing-evidence REQ-GATE-08",
    "missing-evidence REQ-GATE-09",
    // Documentation site: verified by its export and manual review, not by tests (design).
    "missing-evidence REQ-DOC-01",
    "missing-evidence REQ-DOC-02",
    "missing-evidence REQ-DOC-04",
    "missing-evidence REQ-GATE-17",
  ],
};
