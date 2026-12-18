import { createTestContext } from "@modular-cli/sdk/testing";
import { Text, ThemeProvider, useTheme } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { COMPONENT_ENTRIES } from "../domain/catalog.js";
import { GalleryScreen, View } from "./GalleryView.js";

const wait = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));
const DOWN = "\u001B[B";
const ESC = "\u001B";

const mount = (props: Partial<Parameters<typeof GalleryScreen>[0]> = {}) => {
  const onExit = vi.fn();
  const app = render(
    <ThemeProvider theme="dark" colorEnabled={false}>
      <GalleryScreen onExit={onExit} tickMs={10} {...props} />
    </ThemeProvider>,
  );
  return { app, onExit };
};

const press = async (app: ReturnType<typeof render>, ...keys: string[]) => {
  for (const key of keys) {
    app.stdin.write(key);
    await wait();
  }
};

const widest = (frame: string) => Math.max(...frame.split("\n").map((line) => line.length));

describe("GalleryScreen navigation", () => {
  test("REQ-SHOW-04 lists every component and previews the first one", async () => {
    const { app } = mount();
    await wait();
    const frame = app.lastFrame() ?? "";
    for (const { title } of COMPONENT_ENTRIES) expect(frame).toContain(title);
    expect(frame).toContain("Fundação");
    expect(frame).toContain("Props: gap");
    app.unmount();
  });

  test("REQ-SHOW-04 moving to DataTable shows its sample rows and props", async () => {
    const { app } = mount();
    const index = COMPONENT_ENTRIES.findIndex(({ id }) => id === "DataTable");
    await press(app, ...Array.from({ length: index }, () => "j"));
    const frame = app.lastFrame() ?? "";
    expect(frame).toContain("Bruno");
    expect(frame).toContain("Props: columns, rows, width");
    app.unmount();
  });

  test("REQ-SHOW-04 the foundation page closes the list", async () => {
    const { app } = mount();
    await press(app, ...Array.from({ length: COMPONENT_ENTRIES.length }, () => DOWN));
    expect(app.lastFrame()).toContain("ThemeProvider");
    app.unmount();
  });

  test("REQ-SHOW-04 esc on the list exits with code 0", async () => {
    const { app, onExit } = mount();
    await wait();
    await press(app, ESC);
    expect(onExit).toHaveBeenCalledWith(0);
    app.unmount();
  });

  test("REQ-SHOW-04 the exported view mounts with the host's props", async () => {
    const onExit = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <View
          input={{ args: {}, options: {} }}
          context={createTestContext({ addonId: "showcase" })}
          onExit={onExit}
        />
      </ThemeProvider>,
    );
    await wait();
    expect(app.lastFrame()).toContain("Componentes");
    app.unmount();
  });

  test("ctrl+c is left to the host", async () => {
    const { app, onExit } = mount();
    await press(app, "\u0003");
    expect(onExit).not.toHaveBeenCalled();
    app.unmount();
  });
});

const Probe = () => {
  const { theme, colorEnabled } = useTheme();
  return <Text>{`probe ${theme} ${colorEnabled ? "color" : "plain"}`}</Text>;
};
const probeEntry = { ...COMPONENT_ENTRIES[0]!, id: "Probe", title: "Probe" };

describe("GalleryScreen preview controls", () => {
  test("REQ-SHOW-05 t and c change what the preview sees and the hint bar shows it", async () => {
    const { app } = mount({ entries: [probeEntry], demos: { Probe } });
    await wait();
    expect(app.lastFrame()).toContain("probe dark color");
    expect(app.lastFrame()).toContain("tema: escuro");
    await press(app, "t");
    expect(app.lastFrame()).toContain("probe light color");
    expect(app.lastFrame()).toContain("tema: claro");
    await press(app, "c");
    expect(app.lastFrame()).toContain("probe light plain");
    expect(app.lastFrame()).toContain("cor: não");
    app.unmount();
  });

  test("REQ-SHOW-05 the chrome keeps the starting theme while the preview changes", async () => {
    const seen: string[] = [];
    const Spy = () => {
      seen.push(useTheme().theme);
      return <Text>spy</Text>;
    };
    const onExit = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <GalleryScreen onExit={onExit} entries={[probeEntry]} demos={{ Probe }} />
        <Spy />
      </ThemeProvider>,
    );
    await wait();
    await press(app, "t");
    expect(app.lastFrame()).toContain("probe light");
    expect(new Set(seen)).toEqual(new Set(["dark"]));
    app.unmount();
  });

  test("REQ-SHOW-05 width 40 keeps every line of a DataTable preview within 40 columns", async () => {
    const { app } = mount();
    const index = COMPONENT_ENTRIES.findIndex(({ id }) => id === "DataTable");
    await press(app, ...Array.from({ length: index }, () => "j"));
    await press(app, "w"); // auto -> 40
    const frame = app.lastFrame() ?? "";
    expect(frame).toContain("largura: 40");
    const previewLines = frame
      .split("\n")
      .map((line) => line.slice(23))
      .filter((line) => line.includes("│") || line.includes("╭") || line.includes("╰"));
    expect(previewLines.length).toBeGreaterThan(0);
    expect(widest(previewLines.join("\n"))).toBeLessThanOrEqual(41);
    app.unmount();
  });

  test("REQ-SHOW-05 a preset wider than the terminal is limited and says so", async () => {
    const { app } = mount();
    await press(app, "w", "w", "w", "w"); // 40, 60, 80, 120
    expect(app.lastFrame()).toContain("largura: 120 (limitada a");
    app.unmount();
  });
});

describe("GalleryScreen focus", () => {
  test("REQ-SHOW-06 enter focuses an input preview; its keys work and the controls do not leak", async () => {
    const { app, onExit } = mount();
    const index = COMPONENT_ENTRIES.findIndex(({ id }) => id === "SelectList");
    await press(app, ...Array.from({ length: index }, () => "j"));
    await press(app, "\r"); // focus the preview
    await press(app, DOWN, "\r");
    expect(app.lastFrame()).toContain("Escolhida: banana");
    await press(app, "t");
    expect(app.lastFrame()).toContain("tema: escuro");
    expect(onExit).not.toHaveBeenCalled();
    app.unmount();
  });

  test("REQ-SHOW-06 esc returns focus to the list instead of exiting", async () => {
    const { app, onExit } = mount();
    await press(app, "\r");
    expect(app.lastFrame()).toContain("voltar à lista");
    await press(app, ESC);
    expect(onExit).not.toHaveBeenCalled();
    expect(app.lastFrame()).toContain("mover");
    await press(app, ESC);
    expect(onExit).toHaveBeenCalledWith(0);
    app.unmount();
  });

  test("REQ-SHOW-06 a text field keeps '?' and the gallery's own letters", async () => {
    const { app } = mount();
    const index = COMPONENT_ENTRIES.findIndex(({ id }) => id === "TextInput");
    await press(app, ...Array.from({ length: index }, () => "j"));
    await press(app, "\r", "t", "?");
    const frame = app.lastFrame() ?? "";
    expect(frame).toContain("2 caracteres");
    expect(frame).not.toContain("Ajuda");
    app.unmount();
  });

  test("REQ-SHOW-04 ? opens the help and any key closes it", async () => {
    const { app } = mount();
    await press(app, "?");
    expect(app.lastFrame()).toContain("Ajuda");
    await press(app, "x");
    expect(app.lastFrame()).not.toContain("Ajuda");
    app.unmount();
  });

  test("reserved keys keep their meaning: none of the gallery's single letters is reserved", async () => {
    const { RESERVED_KEYS } = await import("@modular-cli/tui-components");
    for (const letter of ["j", "k", "t", "c", "w"]) {
      expect(Object.keys(RESERVED_KEYS)).not.toContain(letter);
    }
  });
});

describe("GalleryScreen error boundary", () => {
  const Boom = () => {
    throw new Error("demo quebrada");
  };

  test("REQ-SHOW-04 a demo that throws shows the showcase error panel and exits 1", async () => {
    const { app, onExit } = mount({ entries: [probeEntry], demos: { Probe: Boom } });
    await wait();
    const frame = app.lastFrame() ?? "";
    expect(frame).toContain('Falha no addon "showcase"');
    expect(frame).not.toContain("demo quebrada");
    expect(onExit).toHaveBeenCalledWith(1);
    app.unmount();
  });
});
