import { canOpenTui, defineAddon, defineCommand } from "@modular-cli/sdk";
import { findEntry } from "./domain/catalog.js";

const handlers = () => import("./adapters/inbound/showcase.handlers.js");

export default defineAddon({
  id: "showcase",
  name: "Showcase",
  version: "0.1.0",
  apiVersion: 1,
  description:
    "Vitrine viva de todos os componentes, blocos e comportamentos de ui do modular-cli.",
  commandPrefix: "showcase",
  commands: [
    defineCommand({
      path: ["showcase", "gallery"],
      summary: "Abre a galeria interativa de componentes",
      description:
        "Lista cada componente de tui-components com prévia ao vivo, tema, cor e largura ajustáveis.",
      examples: ["modular-cli showcase gallery"],
      loadTui: () => import("./tui/GalleryView.js"),
    }),
    defineCommand({
      path: ["showcase", "demo"],
      summary: "Mostra um componente sozinho, com foco e a largura do terminal",
      args: [
        { name: "component", description: "Nome do componente, como SelectList", required: true },
      ],
      examples: ["modular-cli showcase demo SelectList"],
      resolveMode: (input, env) => {
        const component = input.args["component"];
        return canOpenTui(env) &&
          typeof component === "string" &&
          findEntry(component)?.kind === "component"
          ? "tui"
          : "headless";
      },
      loadTui: () => import("./tui/DemoView.js"),
      loadHeadless: async () => (await handlers()).demoHandler,
    }),
    defineCommand({
      path: ["showcase", "catalog"],
      summary: "Lista tudo que a vitrine cobre e onde ver",
      examples: ["modular-cli showcase catalog", "modular-cli showcase catalog --json"],
      loadHeadless: async () => (await handlers()).catalogHandler,
    }),
    defineCommand({
      path: ["showcase", "blocks"],
      summary: "Mostra um exemplo de cada tipo de bloco de apresentação",
      options: [{ name: "kind", description: "Mostra só este tipo de bloco", type: "string" }],
      examples: ["modular-cli showcase blocks", "modular-cli showcase blocks --kind table"],
      loadHeadless: async () => (await handlers()).blocksHandler,
    }),
    defineCommand({
      path: ["showcase", "progress"],
      summary: "Demonstra a barra de progresso da porta ui",
      options: [
        { name: "steps", description: "Número de passos (padrão 20)", type: "number" },
        { name: "delay", description: "Milissegundos entre passos (padrão 60)", type: "number" },
        { name: "fail", description: "Termina a barra em falha", type: "boolean" },
      ],
      examples: ["modular-cli showcase progress --steps 5 --delay 0"],
      loadHeadless: async () => (await handlers()).progressHandler,
    }),
    defineCommand({
      path: ["showcase", "spinner"],
      summary: "Demonstra o spinner da porta ui",
      options: [
        { name: "delay", description: "Milissegundos entre etapas (padrão 600)", type: "number" },
        { name: "fail", description: "Termina o spinner em falha", type: "boolean" },
      ],
      examples: ["modular-cli showcase spinner --fail"],
      loadHeadless: async () => (await handlers()).spinnerHandler,
    }),
    defineCommand({
      path: ["showcase", "errors"],
      summary: "Falha de propósito com a categoria de erro pedida",
      options: [
        {
          name: "category",
          description: "validation, not-found, conflict, network, auth ou internal",
          type: "string",
        },
      ],
      examples: ["modular-cli showcase errors --category not-found"],
      loadHeadless: async () => (await handlers()).errorsHandler,
    }),
  ],
});
