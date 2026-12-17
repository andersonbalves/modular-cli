import { createRequire } from "node:module";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { extractGlobalFlags } from "../src/adapters/inbound/commander/global-flags.js";
import { hostQueryOf } from "../src/domain/host-query.js";

type Predicate = (args: readonly string[]) => boolean;
const require = createRequire(import.meta.url);
const predicateOf = (file: string): Predicate =>
  (require(`../${file}`) as { isReadOnlyQuery: Predicate }).isReadOnlyQuery;

const TOKENS = [
  "self",
  "doctor",
  "commands",
  "describe",
  "status",
  "x",
  "--json",
  "--verbose",
  "--no-tui",
  "--simulate-tui",
  "--debug-telemetry",
  "--theme",
  "--theme=light",
  "--help",
  "-h",
  "--all",
  "--",
];

describe.each(["version-guard.cjs", "launcher-bootstrap.cjs"])("%s", (file) => {
  const isReadOnly = predicateOf(file);

  test("REQ-DIAG-01 agrees with the CLI on which argv is a read-only query", () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...TOKENS), { maxLength: 6 }), (argv) => {
        const extracted = extractGlobalFlags(argv);
        fc.pre(extracted.error === undefined);
        expect(isReadOnly(argv)).toBe(hostQueryOf(extracted.rest).kind !== "other");
      }),
      { numRuns: 2000 },
    );
  });
});
