import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promote, requireRegistry } from "../../../../adapters/outbound/capture/outputs.ts";
import {
  asciicast,
  captureScenario,
  type Recording,
} from "../../../../adapters/outbound/capture/observe.ts";
import { CaptureWorkspace } from "../../../../adapters/outbound/capture/prepare.ts";
import { aggVersion, convertCast } from "../../../../adapters/outbound/gifs/agg.ts";
import type { Scenario } from "../../../../domain/documentation/capture/scenario.ts";
import {
  GIF_COLUMNS,
  GIF_ROWS,
  deriveGifScenarios,
  DEVIN_DEMO_FILE,
  devinDemoScenario,
  overviewScenario,
  parseCatalogComponents,
} from "../../../../domain/documentation/gifs/gif-scenarios.ts";
import { trimLeadingBlank } from "../../../../domain/documentation/gifs/trim-leading-blank.ts";
import {
  checkUniformLandscape,
  gifFileName,
  readGifSize,
  type GifSize,
} from "../../../../domain/documentation/gifs/gif-size.ts";

export type GifRequest = Readonly<{
  repository: string;
  /** Final directory, normally `docs/media`; replaced only after every GIF succeeds. */
  output: string;
  /** The converter executable; defaults to `agg` on the PATH. */
  converter?: string;
  signal: AbortSignal;
}>;

export type GifResult = Readonly<{ components: readonly string[]; bytes: number }>;

/** The catalog is read from the built Showcase, so no list of components is kept by hand. */
const CATALOG_SCENARIO: Scenario = {
  id: "gif-catalog",
  mode: "static",
  command: "modular-cli",
  argv: ["showcase", "catalog", "--json"],
  columns: GIF_COLUMNS,
  rows: GIF_ROWS,
  deadlineMs: 30_000,
  input: [],
  expected: ["Stack"],
  exitCode: 0,
};

/** Record every scenario, convert each cast, check the sizes and promote the whole set at once. */
export async function generateComponentGifs(request: GifRequest): Promise<GifResult> {
  const converter = request.converter ?? "agg";
  const version = await aggVersion(converter, request.signal);
  if (version.isErr()) throw new Error(version.error.message);

  const workspace = await CaptureWorkspace.create();
  const abort = () => workspace.interrupt();
  request.signal.addEventListener("abort", abort, { once: true });
  if (request.signal.aborted) abort();
  const staging = `${request.output}.staging-${process.pid}-${crypto.randomUUID()}`;
  try {
    await workspace.initialize();
    await workspace.copySource(request.repository, null);
    await requireRegistry(request.signal);
    await workspace.buildInputs();

    const catalog = parseCatalogComponents(
      (await captureScenario(workspace, CATALOG_SCENARIO)).stdout,
    );
    if (catalog.isErr()) throw new Error(`catalog-unreadable: ${catalog.error.reason}`);
    const jobs = [
      ...deriveGifScenarios(catalog.value).map(({ component, scenario }) => ({
        scenario,
        file: join("components", gifFileName(component)),
      })),
      { scenario: overviewScenario(catalog.value.length), file: "gallery.gif" },
      { scenario: devinDemoScenario(), file: DEVIN_DEMO_FILE },
    ];

    await mkdir(join(staging, "components"), { recursive: true });
    await mkdir(join(staging, "addons"), { recursive: true });
    const casts = join(workspace.root, "casts");
    await mkdir(casts);
    const sizes = new Map<string, GifSize>();
    let bytes = 0;
    for (const { scenario, file } of jobs) {
      const recording: Recording = await captureScenario(workspace, scenario);
      const cast = join(casts, `${scenario.id}.cast`);
      // The GIF starts on the first painted frame, never on the empty terminal (REQ-GIF-03).
      const events = trimLeadingBlank(recording.events, recording.screens);
      await writeFile(cast, asciicast({ ...recording, events }, scenario.id));
      const gif = join(staging, file);
      const converted = await convertCast({
        command: converter,
        cast,
        gif,
        signal: request.signal,
      });
      if (converted.isErr()) throw new Error(`${scenario.id}: ${converted.error.message}`);
      const content = await readFile(gif);
      const size = readGifSize(content);
      if (size.isErr()) throw new Error(`${scenario.id}: ${size.error}`);
      sizes.set(file, size.value);
      bytes += content.length;
    }
    const uniform = checkUniformLandscape(sizes);
    if (uniform.isErr()) throw new Error(`gif-size: ${uniform.error}`);
    if (request.signal.aborted) throw new Error("interrupted");
    await promote(request.output, staging);
    return { components: jobs.map((job) => job.file), bytes };
  } finally {
    request.signal.removeEventListener("abort", abort);
    await rm(staging, { recursive: true, force: true });
    await workspace.dispose();
  }
}
