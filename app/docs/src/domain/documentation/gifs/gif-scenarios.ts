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
/** Text that is on screen only while a preview has focus. */
const PREVIEW_ANCHOR = "voltar à lista";

type Key = Readonly<{ text: string; pauseMs: number }>;
const WALK_PAUSE_MS = 40;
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
};

const kebab = (name: string) => gifFileName(name).slice(0, -4);

const scenarioOf = (
  id: string,
  input: Scenario["input"],
  expected: readonly string[],
): Scenario => ({
  id,
  mode: "replay",
  command: "modular-cli",
  argv: ["showcase", "gallery"],
  columns: GIF_COLUMNS,
  rows: GIF_ROWS,
  deadlineMs: 90_000,
  input,
  expected: [...expected],
  exitCode: 0,
});

/** One recording per catalog component: walk to it, focus its preview, press its keys, leave. */
export function deriveGifScenarios(components: readonly CatalogComponent[]): GifScenario[] {
  return components.map((component, index) => {
    const interaction = INTERACTIONS[component.id];
    const input: Scenario["input"] = [
      ...Array.from({ length: index }, () => ({
        after: LIST_ANCHOR,
        text: DOWN,
        pauseMs: WALK_PAUSE_MS,
      })),
      { after: LIST_ANCHOR, text: ENTER, pauseMs: 400 },
      ...(interaction?.keys ?? []).map((key) => ({ after: PREVIEW_ANCHOR, ...key })),
      {
        after: PREVIEW_ANCHOR,
        text: ESC,
        pauseMs: ANIMATED.has(component.id) ? HOLD_ANIMATED_MS : HOLD_STATIC_MS,
      },
      { after: LIST_ANCHOR, text: ESC, pauseMs: 50 },
    ];
    return {
      component: component.id,
      scenario: scenarioOf(`gif-${kebab(component.id)}`, input, [
        component.title,
        ...(interaction?.expected ?? []),
      ]),
    };
  });
}

/** The overview: browse a few components, switch the theme and come back. */
export function overviewScenario(componentCount: number): Scenario {
  const walk = Math.max(0, Math.min(3, componentCount - 1));
  const step = (text: string, pauseMs: number) => ({ after: LIST_ANCHOR, text, pauseMs });
  return scenarioOf(
    "gif-gallery",
    [
      ...Array.from({ length: walk }, () => step(DOWN, 700)),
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
  if (!keys) return "sem teclas na prévia; só a navegação da galeria";
  const typedText = keys.every((key) => key.text.length === 1 && /[A-Za-z ]/.test(key.text));
  return typedText
    ? `digita “${keys.map((key) => key.text).join("")}”`
    : keys.map((key) => KEY_WORDS[key.text] ?? key.text).join(" ");
}
