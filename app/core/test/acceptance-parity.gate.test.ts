/**
 * Induced failures on both executors (REQ-RUN-02). Opt-in, as it needs cargo, the built CLI and
 * the local services: `ACCEPTANCE_PARITY=1 pnpm exec vitest run test/acceptance-parity`.
 */
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { expect, test } from "vitest";

const CORE = join(import.meta.dirname, "..");
const FIXTURE = "parity-fixtures/failures/falhas.feature";

test.runIf(process.env["ACCEPTANCE_PARITY"] === "1")(
  "REQ-RUN-02 both executors name the same failing step of every induced failure",
  () => {
    const { status, stdout } = spawnSync(
      process.execPath,
      ["bench/suite.ts", "parity", "parity-fixtures/failures"],
      { cwd: CORE, encoding: "utf8", timeout: 300_000 },
    );
    const early = 'executo "--version" e envio SIGINT quando o stderr contiver "marcador ausente"';
    const expected = [
      [8, "failed", "o código de saída é 7"],
      [13, "failed", early],
      [17, "undefined", "faço algo que ninguém definiu"],
    ] as const;

    expect(status).toBe(1);
    expect(stdout.split("\n").filter((line) => line.startsWith(`${FIXTURE}:`))).toEqual(
      expected
        .flatMap(([line, outcome, step]) =>
          ["cucumber", "rust"].map(
            (runner) => `${FIXTURE}:${line}: ${runner}: ${outcome} at "${step}"`,
          ),
        )
        .sort(),
    );
    expect(stdout).toContain("parity: failed");
  },
  360_000,
);
