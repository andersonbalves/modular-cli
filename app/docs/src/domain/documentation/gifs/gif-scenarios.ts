import { err, ok, type Result } from "neverthrow";
import { z } from "zod";
import type { Scenario } from "../capture/scenario.ts";
import { gifFileName } from "./gif-size.ts";

/** One size for every demo keeps the grid uniform; 100x24 is about 16:9 in the default font (REQ-GIF-03). */
export const GIF_COLUMNS = 100;
export const GIF_ROWS = 24;

export type CatalogComponent = Readonly<{ id: string; title: string }>;
export type GifScenario = Readonly<{ component: string; scenario: Scenario }>;
export type CatalogUnreadable = Readonly<{ kind: "catalog-unreadable"; reason: string }>;

const entrySchema = z.object({ id: z.string(), kind: z.string(), title: z.string() });
const envelopeSchema = z.object({ ok: z.literal(true), data: z.array(entrySchema) });

/** Read the components out of `showcase catalog --json`, keeping the catalog's order. */
export function parseCatalogComponents(
  stdout: string,
): Result<CatalogComponent[], CatalogUnreadable> {
  let raw: unknown;
  try {
    raw = JSON.parse(stdout);
  } catch {
    return err({ kind: "catalog-unreadable", reason: "output is not JSON" });
  }
  const parsed = envelopeSchema.safeParse(raw);
  if (!parsed.success)
    return err({
      kind: "catalog-unreadable",
      reason: "not a success envelope with a list of entries",
    });
  return ok(parsed.data.data.filter((entry) => entry.kind === "component"));
}

const DOWN = "\x1b[B";
const ENTER = "\r";
const ESC = "\x1b";
/** Text that is on screen whenever the gallery is open, used to sequence each key press. */
const LIST_ANCHOR = "abrir";
/** The key hint of `showcase demo` (`esc sair`): on screen for the whole recording. */
const DEMO_ANCHOR = "sair";

type Key = Readonly<{ text: string; pauseMs: number }>;
/** How long the overview rests on each component, so its preview can be seen. */
const OVERVIEW_PAUSE_MS = 900;
const ANIMATED = new Set(["Spinner", "ProgressBar", "TaskList"]);
const HOLD_ANIMATED_MS = 3000;
const HOLD_STATIC_MS = 1800;

const typed = (text: string): Key[] => [...text].map((char) => ({ text: char, pauseMs: 140 }));

/** What to press inside the preview, and what must then be visible, for components that react to keys. */
const INTERACTIONS: Readonly<
  Record<string, { keys: readonly Key[]; expected: readonly string[] }>
> = {
  SelectList: {
    keys: [
      { text: DOWN, pauseMs: 500 },
      { text: DOWN, pauseMs: 500 },
      { text: ENTER, pauseMs: 600 },
    ],
    expected: ["Escolhida: caju"],
  },
  MultiSelectList: {
    keys: [
      { text: DOWN, pauseMs: 500 },
      { text: " ", pauseMs: 500 },
      { text: DOWN, pauseMs: 500 },
      { text: " ", pauseMs: 500 },
      { text: ENTER, pauseMs: 600 },
    ],
    expected: ["Confirmadas:"],
  },
  TextInput: { keys: typed("Ola mundo"), expected: ["Você digitou 9 caracteres"] },
  PromptInput: {
    keys: [...typed("@RE"), { text: "\t", pauseMs: 500 }, { text: ENTER, pauseMs: 600 }],
    expected: ["Enviado: @README.md"],
  },
  Collapsible: { keys: [{ text: ENTER, pauseMs: 600 }], expected: ["Li o arquivo."] },
  ScrollView: { keys: [{ text: "\u001B[5~", pauseMs: 800 }], expected: ["Linha 10 do registro"] },
};

const kebab = (name: string) => gifFileName(name).slice(0, -4);

const scenarioOf = (
  id: string,
  argv: readonly string[],
  input: Scenario["input"],
  expected: readonly string[],
): Scenario => ({
  id,
  mode: "replay",
  command: "modular-cli",
  argv: [...argv],
  columns: GIF_COLUMNS,
  rows: GIF_ROWS,
  deadlineMs: 90_000,
  input,
  expected: [...expected],
  exitCode: 0,
});

/** One recording per catalog component: `showcase demo <Name>` alone, its keys, a hold, then esc. */
export function deriveGifScenarios(components: readonly CatalogComponent[]): GifScenario[] {
  return components.map((component) => {
    const interaction = INTERACTIONS[component.id];
    const input: Scenario["input"] = [
      ...(interaction?.keys ?? []).map((key) => ({ after: DEMO_ANCHOR, ...key })),
      {
        after: DEMO_ANCHOR,
        text: ESC,
        pauseMs: ANIMATED.has(component.id) ? HOLD_ANIMATED_MS : HOLD_STATIC_MS,
      },
    ];
    return {
      component: component.id,
      scenario: scenarioOf(
        `gif-${kebab(component.id)}`,
        ["showcase", "demo", component.id],
        input,
        [component.title, ...(interaction?.expected ?? [])],
      ),
    };
  });
}

/** Where the demo of the Devin example addon goes, under `docs/media` (REQ-GIF-07). */
export const DEVIN_DEMO_FILE = "addons/devin.gif";
const DEVIN_PROMPT = "adicione uma seção de uso ao README";
/** The keys of the Devin demo, as text for the page's alternative text. */
export const DEVIN_DEMO_KEYS = `digita “${DEVIN_PROMPT}”, Enter, Enter para permitir a edição e /exit`;
const KEY_HINTS = "ctrl+c sair";

/**
 * The Devin example addon answering one prompt, with `demo/devin` (a scripted ACP agent) standing in
 * for the real Devin: an edit with its diff, the permission and the answer, then `/exit`.
 */
export function devinDemoScenario(): Scenario {
  return scenarioOf(
    "gif-devin",
    ["devin"],
    [
      ...typed(DEVIN_PROMPT).map((key) => ({ after: KEY_HINTS, ...key })),
      { after: KEY_HINTS, text: ENTER, pauseMs: 400 },
      { after: "Permitir uma vez", text: ENTER, pauseMs: 1800 },
      // `/exit` opens the completion list: the first Enter accepts it, the second sends it.
      { after: "exemplo de configuração", text: "/exit", pauseMs: 3000 },
      { after: "/exit", text: ENTER, pauseMs: 500 },
      { after: "/exit", text: ENTER, pauseMs: 300 },
    ],
    ["Edit README.md", "Adicionei a seção", "exemplo de configuração"],
  );
}

/** The keys of the overview, as text for the page's alternative text. */
export const OVERVIEW_KEYS = "↓ por todos os componentes, t, t, Esc";

/** The overview: select every component in catalog order, switch the theme and leave (REQ-GIF-01). */
export function overviewScenario(componentCount: number): Scenario {
  const step = (text: string, pauseMs: number) => ({ after: LIST_ANCHOR, text, pauseMs });
  return scenarioOf(
    "gif-gallery",
    ["showcase", "gallery"],
    [
      ...Array.from({ length: Math.max(0, componentCount - 1) }, () =>
        step(DOWN, OVERVIEW_PAUSE_MS),
      ),
      step("t", 1200),
      step("t", 1200),
      step(ESC, 800),
    ],
    [LIST_ANCHOR],
  );
}

const KEY_WORDS: Readonly<Record<string, string>> = {
  [DOWN]: "↓",
  [ENTER]: "Enter",
  " ": "Espaço",
};

/** The keys a component's recording presses, as text for the page's alternative text. */
export function describeKeys(component: string): string {
  const keys = INTERACTIONS[component]?.keys;
  if (!keys) return "nenhuma; o componente aparece sozinho e a gravação sai com Esc";
  const typedText = keys.every((key) => key.text.length === 1 && /[A-Za-z ]/.test(key.text));
  return typedText
    ? `digita “${keys.map((key) => key.text).join("")}”`
    : keys.map((key) => KEY_WORDS[key.text] ?? key.text).join(" ");
}
