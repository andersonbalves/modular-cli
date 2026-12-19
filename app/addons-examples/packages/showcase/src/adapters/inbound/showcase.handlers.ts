import {
  BLOCK_KINDS,
  cliError,
  err,
  ok,
  ResultAsync,
  sdkErrors,
  type Block,
  type CommandInput,
  type HeadlessContext,
  type HeadlessOutput,
  type BlockKind,
  type HeadlessModule,
  type JsonValue,
} from "@modular-cli/sdk";
import { BLOCK_SAMPLES } from "../../domain/block-samples.js";
import { CATALOG, COMPONENT_ENTRIES, findEntry } from "../../domain/catalog.js";
import { ERROR_DEMO_CATEGORIES, errorDemo } from "../../domain/error-demos.js";
import { intOption } from "../../domain/numbers.js";

// The package carries no Node types; this is the only timer the demos need.
declare const setTimeout: (callback: () => void, ms: number) => unknown;

const DEFAULT_STEPS = 20;
const DEFAULT_DELAY_MS = 60;

const pause = (ms: number): Promise<void> =>
  ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve();

export const catalogHandler: HeadlessModule = {
  execute() {
    return ok({
      data: CATALOG.map(({ id, kind, title, summary, where }) => ({
        id,
        kind,
        title,
        summary,
        where,
      })) satisfies JsonValue,
      blocks: [
        {
          kind: "table",
          columns: [
            { key: "kind", header: "Tipo" },
            { key: "title", header: "Nome" },
            { key: "where", header: "Onde ver" },
          ],
          rows: CATALOG.map(({ kind, title, where }) => ({ kind, title, where })),
        },
      ],
    });
  },
};

const isBlockKind = (value: string): value is BlockKind =>
  (BLOCK_KINDS as readonly string[]).includes(value);

export const blocksHandler: HeadlessModule = {
  execute(input) {
    const kind = input.options["kind"];
    if (kind === undefined) {
      const blocks: Block[] = BLOCK_KINDS.map((each) => ({
        kind: "section",
        title: each,
        blocks: BLOCK_SAMPLES[each],
      }));
      return ok({ data: { kinds: [...BLOCK_KINDS] }, blocks });
    }
    if (typeof kind !== "string" || !isBlockKind(kind)) {
      return err(
        cliError.validation(
          "INVALID_BLOCK_KIND",
          `Tipo de bloco desconhecido: ${String(kind)}. Tipos válidos: ${BLOCK_KINDS.join(", ")}.`,
          { hint: "Use --kind com um dos tipos listados, ou omita para ver todos." },
        ),
      );
    }
    return ok({ data: { kinds: [kind] }, blocks: BLOCK_SAMPLES[kind] });
  },
};

export const progressHandler: HeadlessModule = {
  execute: (input, context) => ResultAsync.fromSafePromise(runProgress(input, context)),
};

const runProgress = async (
  input: CommandInput,
  context: HeadlessContext,
): Promise<HeadlessOutput> => {
  const steps = intOption(input.options["steps"], DEFAULT_STEPS, 1, 1000);
  const delay = intOption(input.options["delay"], DEFAULT_DELAY_MS, 0, 5000);
  const fails = input.options["fail"] === true;
  const stopAt = fails ? Math.floor(steps / 2) : steps;

  const bar = context.ui.progress({ total: steps, label: "Demonstração" });
  for (let done = 0; done < stopAt; done += 1) {
    await pause(delay);
    bar.advance();
  }
  if (fails) bar.fail();
  else bar.done();
  return {
    data: { steps, completed: stopAt, failed: fails },
    blocks: [
      {
        kind: "status",
        level: fails ? "warning" : "success",
        text: fails
          ? `Barra interrompida no passo ${stopAt} de ${steps}.`
          : `Barra concluída em ${steps} passos.`,
      },
    ],
  };
};

export const spinnerHandler: HeadlessModule = {
  execute: (input, context) => ResultAsync.fromSafePromise(runSpinner(input, context)),
};

const runSpinner = async (
  input: CommandInput,
  context: HeadlessContext,
): Promise<HeadlessOutput> => {
  const delay = intOption(input.options["delay"], DEFAULT_DELAY_MS * 10, 0, 5000);
  const fails = input.options["fail"] === true;

  const spinner = context.ui.spinner("Preparando a demonstração");
  await pause(delay);
  spinner.update("Quase lá");
  await pause(delay);
  if (fails) spinner.fail("A demonstração falhou");
  else spinner.succeed("Demonstração concluída");
  return { data: { failed: fails } };
};

export const errorsHandler: HeadlessModule = {
  execute(input) {
    const category = input.options["category"];
    const demo = errorDemo(category);
    if (demo) return err(demo);
    return err(
      cliError.validation(
        "INVALID_CATEGORY",
        `Categoria desconhecida: ${String(category)}. Categorias válidas: ${ERROR_DEMO_CATEGORIES.join(", ")}.`,
        { hint: "Use --category com uma das categorias listadas." },
      ),
    );
  },
};

/**
 * Reached headless only: an unknown name, or a known one where no TUI can open (REQ-SHOW-10). A
 * known name on a terminal opens `DemoView` instead.
 */
export const demoHandler: HeadlessModule = {
  execute(input) {
    const component = input.args["component"];
    if (typeof component === "string" && findEntry(component)?.kind === "component") {
      return err(sdkErrors.tuiRequired(`showcase demo ${component}`));
    }
    const names = COMPONENT_ENTRIES.map(({ id }) => id);
    return err(
      cliError.validation(
        "UNKNOWN_COMPONENT",
        `Componente desconhecido '${String(component)}'. Use um de: ${names.join(", ")}.`,
        {
          hint: "Veja os componentes com: modular-cli showcase catalog",
          details: { components: names.join(", ") },
        },
      ),
    );
  },
};
