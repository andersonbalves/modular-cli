import {
  captureSelection,
  captureTuiPreviews,
} from "../../../../adapters/outbound/reference/capture-tui-previews.ts";
import { writeLegacyApi } from "../../../../adapters/outbound/reference/write-legacy-api.ts";
import { cp, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { CaptureWorkspace } from "../../../../adapters/outbound/capture/prepare.ts";
import {
  asciicast,
  captureScenario,
  type Recording,
} from "../../../../adapters/outbound/capture/observe.ts";
import { checkLinks } from "../../../../adapters/outbound/reference/check-links.ts";
import { generateReviewedContent } from "../../../../adapters/outbound/reference/reviewed-content.ts";
import { generateReference } from "../../../../adapters/outbound/reference/generate-reference.ts";
import { plan, type Scenario } from "../../../../domain/documentation/capture/scenario.ts";

export type CaptureRequest = Readonly<{
  repository: string;
  revision: string | null;
  output: string | null;
  siteOutput?: string | null;
  developmentOutput?: string | null;
  basePath?: string;
  signal: AbortSignal;
}>;

async function rejectTrackedRecordings(
  workspace: CaptureWorkspace,
  request: CaptureRequest,
): Promise<void> {
  const args =
    request.revision === null
      ? ["ls-files", "-z", "--", "app/docs"]
      : ["ls-tree", "-r", "-z", "--name-only", request.revision, "--", "app/docs"];
  const files = await workspace.run(
    "git",
    args,
    request.repository,
    "inspect tracked recordings",
    30_000,
    32 * 1024 * 1024,
  );
  if (
    files
      .split("\0")
      .some(
        (name) =>
          /\.(?:ansi|cast)$/i.test(name) || /^app\/docs\/(?:public\/)?generated\//.test(name),
      )
  ) {
    throw new Error(
      "tracked generated recording found under app/docs; remove it from Git before verification",
    );
  }
}

async function verifyRunnerRevision(
  workspace: CaptureWorkspace,
  request: CaptureRequest,
): Promise<void> {
  if (request.revision === null) return;
  const paths = [
    "app/docs/src/adapters/outbound/capture",
    "app/docs/src/application/documentation/flows/capture-examples",
    "app/docs/src/domain/documentation/capture",
    "app/docs/src/bootstrap/capture.ts",
    "app/docs/package.json",
    "app/docs/pnpm-lock.yaml",
    "app/docs/pnpm-workspace.yaml",
    "scripts/prek-wrapper.mjs",
    "scripts/verify-docs-push.mjs",
  ];
  try {
    await workspace.run(
      "git",
      ["diff", "--quiet", request.revision, "--", ...paths],
      request.repository,
      "compare verifier with revision",
      30_000,
    );
    const untracked = await workspace.run(
      "git",
      ["ls-files", "--others", "--exclude-standard", "-z", "--", ...paths],
      request.repository,
      "inspect verifier files",
      30_000,
      1024 * 1024,
    );
    if (untracked.length) throw new Error("untracked verifier files");
  } catch {
    throw new Error(
      "documentation verifier differs from the outgoing revision; use a clean checkout of that revision and run task docs:verify -- --revision HEAD",
    );
  }
}

async function requireRegistry(signal: AbortSignal): Promise<void> {
  try {
    const response = await fetch("http://localhost:48873/-/ping", {
      signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
    });
    if (!response.ok) throw new Error("unavailable");
  } catch {
    if (signal.aborted) throw new Error("interrupted");
    throw new Error(
      "local registry unavailable at localhost:48873; start it with task registry:up",
    );
  }
}

async function writeCaptures(staging: string, recordings: readonly Recording[]): Promise<void> {
  await mkdir(staging);
  for (const recording of recordings) {
    const { scenario } = recording;
    if (scenario.mode === "static") {
      await writeFile(join(staging, `${scenario.id}.ansi`), recording.stdout);
      await writeFile(join(staging, `${scenario.id}.stderr.ansi`), recording.stderr);
    } else {
      await writeFile(join(staging, `${scenario.id}.cast`), asciicast(recording));
      await writeFile(
        join(staging, `${scenario.id}.transcript.txt`),
        recording.screens.join("\n\n"),
      );
    }
  }
}

/** Replace only after all generation succeeds; retain the previous directory on failure. */
async function promote(output: string, staging: string): Promise<void> {
  const lock = `${output}.lock`;
  try {
    await mkdir(lock);
  } catch {
    throw new Error("capture output is busy; retry after the other run finishes");
  }
  const previous = `${staging}.previous`;
  let movedPrevious = false;
  try {
    try {
      await rename(output, previous);
      movedPrevious = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    try {
      await rename(staging, output);
    } catch (error) {
      if (movedPrevious) await rename(previous, output);
      throw error;
    }
    if (movedPrevious) await rm(previous, { recursive: true, force: true });
  } finally {
    await rm(lock, { recursive: true, force: true });
  }
}

/** Read every `app/docs/scenarios/*.yaml`, plan each file and require unique ids across all of them. */
async function readScenarios(snapshot: string): Promise<readonly Scenario[]> {
  const dir = join(snapshot, "app/docs/scenarios");
  const names = (await readdir(dir)).filter((name) => name.endsWith(".yaml")).sort();
  if (names.length === 0) throw new Error("scenario source app/docs/scenarios has no files");
  const all: Scenario[] = [];
  for (const name of names) {
    let raw: unknown;
    try {
      raw = parse(await readFile(join(dir, name), "utf8"));
    } catch {
      throw new Error(`scenario source app/docs/scenarios/${name} is missing or malformed`);
    }
    const planned = plan(raw);
    if (planned.isErr()) throw new Error(`scenario source ${name}: ${planned.error.reason}`);
    all.push(...planned.value);
  }
  const ids = new Set(all.map((scenario) => scenario.id));
  if (ids.size !== all.length)
    throw new Error("scenario source: duplicate scenario id across files");
  return all;
}

/** Resolve source, validate scenarios, build isolated inputs, capture and optionally publish. */
export async function captureExamples(request: CaptureRequest): Promise<readonly string[]> {
  const workspace = await CaptureWorkspace.create();
  const abort = () => workspace.interrupt();
  request.signal.addEventListener("abort", abort, { once: true });
  if (request.signal.aborted) abort();
  try {
    await workspace.initialize();
    await workspace.copySource(request.repository, request.revision);
    await rejectTrackedRecordings(workspace, request);
    await verifyRunnerRevision(workspace, request);
    const scenarios = await readScenarios(workspace.snapshot);
    await requireRegistry(request.signal);
    await workspace.buildInputs();
    const recordings: Recording[] = [];
    for (const scenario of scenarios) recordings.push(await captureScenario(workspace, scenario));
    if (request.output !== null) {
      const parent = join(request.repository, "app/docs");
      const staging = join(parent, `.capture-${process.pid}-${crypto.randomUUID()}`);
      try {
        await writeCaptures(staging, recordings);
        await promote(request.output, staging);
      } finally {
        await rm(staging, { recursive: true, force: true });
      }
    }
    if (request.siteOutput || request.developmentOutput) {
      const docs = join(workspace.snapshot, "app/docs");
      await writeCaptures(join(docs, "generated"), recordings);
      await workspace.run("pnpm", ["install", "--frozen-lockfile"], docs, "docs: install");
      await generateReference(workspace);
      await captureTuiPreviews(workspace.snapshot, join(docs, "generated"));
      await captureSelection(workspace.snapshot, join(docs, "generated"), request.signal);
      await generateReviewedContent(workspace);
      await writeLegacyApi(join(docs, "public/generated/reference"), request.basePath ?? "");
      if (request.developmentOutput) {
        const output = request.developmentOutput;
        const publicParent = join(request.repository, "app/docs/public/generated");
        const reference = join(publicParent, "reference");
        await mkdir(publicParent, { recursive: true });
        const generatedStaging = `${output}.staging-${process.pid}-${crypto.randomUUID()}`;
        const referenceStaging = `${reference}.staging-${process.pid}-${crypto.randomUUID()}`;
        const reviewed = join(request.repository, "app/docs/content/docs/arquitetura/gerado");
        const reviewedStaging = `${reviewed}.staging-${process.pid}-${crypto.randomUUID()}`;
        try {
          await cp(join(docs, "generated"), generatedStaging, {
            recursive: true,
            errorOnExist: true,
            force: false,
          });
          await cp(join(docs, "public/generated/reference"), referenceStaging, {
            recursive: true,
            errorOnExist: true,
            force: false,
          });
          await cp(join(docs, "content/docs/arquitetura/gerado"), reviewedStaging, {
            recursive: true,
            errorOnExist: true,
            force: false,
          });
          if (request.signal.aborted) throw new Error("interrupted");
          await promote(reference, referenceStaging);
          await promote(reviewed, reviewedStaging);
          await promote(output, generatedStaging);
        } finally {
          await rm(generatedStaging, { recursive: true, force: true });
          await rm(referenceStaging, { recursive: true, force: true });
          await rm(reviewedStaging, { recursive: true, force: true });
        }
      }
      if (!request.siteOutput) return recordings.map((recording) => recording.scenario.id);
      await workspace.run("pnpm", ["run", "build:next"], docs, "docs: export", 600_000, null, {
        DOCS_BASE_PATH: request.basePath ?? "",
        NODE_ENV: "production",
      });
      await writeFile(
        join(docs, "out", ".docs-build.json"),
        JSON.stringify({ basePath: request.basePath ?? "" }) + "\n",
      );
      await checkLinks(join(docs, "out"), request.basePath ?? "");
      const stagedSite = `${request.siteOutput}.staging-${process.pid}-${crypto.randomUUID()}`;
      try {
        await cp(join(docs, "out"), stagedSite, {
          recursive: true,
          errorOnExist: true,
          force: false,
        });
        if (request.signal.aborted) throw new Error("interrupted");
        await promote(request.siteOutput, stagedSite);
      } finally {
        await rm(stagedSite, { recursive: true, force: true });
      }
    }
    return recordings.map((recording) => recording.scenario.id);
  } finally {
    request.signal.removeEventListener("abort", abort);
    await workspace.dispose();
  }
}
