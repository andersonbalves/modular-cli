import { describe, expect, it } from "vitest";
import {
  GIF_COLUMNS,
  GIF_ROWS,
  deriveGifScenarios,
  DEVIN_DEMO_FILE,
  DEVIN_DEMO_KEYS,
  devinDemoScenario,
  describeKeys,
  OVERVIEW_KEYS,
  overviewScenario,
  parseCatalogComponents,
} from "./gif-scenarios";

const catalog = [
  { id: "Stack", kind: "component", title: "Stack" },
  { id: "SelectList", kind: "component", title: "SelectList" },
  { id: "TextInput", kind: "component", title: "TextInput" },
  { id: "block:table", kind: "block", title: "table" },
  { id: "ui:spinner", kind: "ui", title: "ui.spinner" },
];

describe("parseCatalogComponents", () => {
  const envelope = (data: unknown) => JSON.stringify({ schemaVersion: 1, ok: true, data });

  it("keeps only components, in catalog order", () => {
    expect(
      parseCatalogComponents(envelope(catalog))
        ._unsafeUnwrap()
        .map((c) => c.id),
    ).toEqual(["Stack", "SelectList", "TextInput"]);
  });

  it("rejects output that is not a success envelope with a list of entries", () => {
    for (const text of ["", "not json", JSON.stringify({ ok: false }), envelope({ a: 1 })])
      expect(parseCatalogComponents(text).isErr(), text).toBe(true);
  });
});

describe("deriveGifScenarios", () => {
  const scenarios = () =>
    deriveGifScenarios(
      parseCatalogComponents(JSON.stringify({ ok: true, data: catalog }))._unsafeUnwrap(),
    );

  it("derives one scenario per catalog component", () => {
    expect(scenarios().map((s) => s.component)).toEqual(["Stack", "SelectList", "TextInput"]);
  });

  it("derives none for blocks and ui entries", () => {
    expect(scenarios().some((s) => s.component.startsWith("block:"))).toBe(false);
  });

  it("records the component alone with showcase demo", () => {
    for (const { component, scenario } of scenarios()) {
      expect(scenario.argv).toEqual(["showcase", "demo", component]);
      expect([scenario.columns, scenario.rows]).toEqual([GIF_COLUMNS, GIF_ROWS]);
      expect(scenario.mode).toBe("replay");
    }
  });

  it("never walks the gallery: a static component only holds and leaves with esc", () => {
    const [stack] = scenarios();
    expect(stack!.scenario.input.map(({ after, text }) => [after, text])).toEqual([
      ["sair", "\x1b"],
    ]);
    for (const { scenario } of scenarios()) {
      expect(scenario.input.every(({ after }) => after === "sair")).toBe(true);
      expect(scenario.input.at(-1)?.text).toBe("\x1b");
    }
  });

  it("scripts the keys of an interactive component and expects its visible result", () => {
    const select = scenarios()[1]!.scenario;
    expect(select.input.map((i) => i.text)).toContain("\r");
    expect(select.expected).toContain("Escolhida: caju");
    const text = scenarios()[2]!.scenario;
    expect(
      text.input.filter((i) => i.text.length === 1 && /[a-z ]/i.test(i.text)).length,
    ).toBeGreaterThan(3);
  });

  it("gives every scenario a unique id that is safe as a file name", () => {
    const ids = scenarios().map((s) => s.scenario.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z][a-z0-9-]*$/);
  });

  it("paces every key press with a pause so the recording is watchable", () => {
    for (const { scenario } of scenarios())
      for (const step of scenario.input) expect(step.pauseMs ?? 0).toBeGreaterThan(0);
  });
});

describe("overviewScenario", () => {
  it("shows the gallery, switches the theme and leaves", () => {
    const scenario = overviewScenario(3);
    expect(scenario.argv).toEqual(["showcase", "gallery"]);
    expect(scenario.input.map((i) => i.text)).toContain("t");
    expect(scenario.input.at(-1)?.text).toBe("\x1b");
  });

  it("selects every component in catalog order, pausing on each", () => {
    const steps = overviewScenario(16).input;
    const downs = steps.filter(({ text }) => text === "\x1b[B");
    expect(downs).toHaveLength(15);
    expect(steps.slice(0, 15)).toEqual(downs);
    for (const { pauseMs } of downs) expect(pauseMs).toBeGreaterThanOrEqual(800);
  });

  it("describes its keys for the alternative text", () => {
    expect(OVERVIEW_KEYS).toContain("↓");
    expect(OVERVIEW_KEYS).toContain("t");
  });
});

describe("describeKeys", () => {
  it("says which keys the recording presses, in words a reader can follow", () => {
    expect(describeKeys("SelectList")).toBe("↓ ↓ Enter");
    expect(describeKeys("MultiSelectList")).toBe("↓ Espaço ↓ Espaço Enter");
    expect(describeKeys("TextInput")).toBe("digita “Ola mundo”");
  });

  it("says when a component's recording presses no keys of its own", () => {
    expect(describeKeys("Stack")).toBe(
      "nenhuma; o componente aparece sozinho e a gravação sai com Esc",
    );
  });
});

describe("REQ-GIF-07 devinDemoScenario", () => {
  it("runs the devin command, types a prompt, allows the edit and leaves with /exit", () => {
    const scenario = devinDemoScenario();
    expect(scenario.argv).toEqual(["devin"]);
    expect(scenario.columns).toBe(GIF_COLUMNS);
    expect(scenario.rows).toBe(GIF_ROWS);
    const texts = scenario.input.map((step) => step.text);
    expect(texts.join("")).toContain("adicione uma seção de uso ao README\r");
    expect(scenario.input.find((step) => step.after === "Permitir uma vez")?.text).toBe("\r");
    expect(texts.slice(-3)).toEqual(["/exit", "\r", "\r"]);
    expect(scenario.expected).toContain("Edit README.md");
    for (const step of scenario.input) expect(step.pauseMs ?? 0).toBeGreaterThan(0);
    expect(DEVIN_DEMO_KEYS).toContain("/exit");
    expect(DEVIN_DEMO_FILE).toBe("addons/devin.gif");
  });
});
