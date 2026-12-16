import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { createProcessScope } from "../acceptance/steps/support/processes.ts";
import { canRunAlongside } from "../acceptance/steps/support/serial.ts";
import { createSharedResource } from "../acceptance/steps/support/shared.ts";

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const pickle = (...texts: string[]) => ({ steps: texts.map((text) => ({ text })) });
const reset = "o registro de requisições do stub Devin está vazio";

describe("REQ-RUN-01 isolation of parallel scenarios", () => {
  test("only one scenario that resets the stub runs at a time", () => {
    expect(canRunAlongside(pickle(reset), [pickle(reset)])).toBe(false);
    expect(canRunAlongside(pickle(reset), [pickle("executo")])).toBe(true);
    expect(canRunAlongside(pickle("executo"), [pickle(reset)])).toBe(true);
  });

  test("workers build a shared resource once and the last one removes it", async () => {
    const root = await mkdtemp(join(tmpdir(), "shared-"));
    roots.push(root);
    const path = join(root, "template");
    let builds = 0;
    const build = async (directory: string) => {
      builds += 1;
      await writeFile(join(directory, "ready"), "yes");
    };
    const [first, second] = ["1", "2"].map((user) => createSharedResource(path, user, build));
    await Promise.all([first!.acquire(), second!.acquire()]);
    expect(builds).toBe(1);
    await first!.release();
    await expect(stat(join(path, "ready"))).resolves.toBeDefined();
    await second!.release();
    await expect(stat(path)).rejects.toThrow();
  });

  test("a failed build fails every worker instead of leaving them waiting", async () => {
    const root = await mkdtemp(join(tmpdir(), "shared-"));
    roots.push(root);
    const build = () => Promise.reject(new Error("registry down"));
    const users = ["1", "2"].map((user) =>
      createSharedResource(join(root, "template"), user, build),
    );
    const results = await Promise.allSettled(users.map((user) => user.acquire()));
    expect(results.map(({ status }) => status)).toEqual(["rejected", "rejected"]);
  });

  test("the exits of a disposed scope are the evidence of the scenario", async () => {
    const scope = createProcessScope();
    await scope.start(process.execPath, ["-e", "process.exit(3)"], {}).finished;
    await scope.dispose();
    await expect(scope.exits()).resolves.toEqual([{ code: 3, signal: null }]);
  });
});
