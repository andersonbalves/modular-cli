import { readFileSync } from "node:fs";
import { ResultAsync, ok } from "@modular-cli/sdk";

// Community addon that starts `node` through the process port (REQ-PORT-11, REQ-PORT-12).
const collect = async (handle) => {
  const chunks = [];
  for await (const chunk of handle.stdout) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
};

const recorded = async (path) => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      if (readFileSync(path, "utf8") !== "") return;
    } catch {
      // not written yet
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
};

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

export default {
  id: "spawner",
  name: "Spawner",
  version: "1.0.0",
  apiVersion: 1,
  description: "Addon que inicia processos pela porta",
  commandPrefix: "spawner",
  permissions: { spawn: ["node"] },
  commands: [
    {
      path: ["spawner", "eco"],
      summary: "Inicia node, lê a saída e espera o fim",
      loadHeadless: async () => ({
        execute: (_input, context) =>
          context.process
            .spawn("node", ["-e", "process.stdout.write('olá do filho')"])
            .andThen((handle) =>
              ResultAsync.fromSafePromise(collect(handle)).map((saida) => ({
                data: { saida },
                blocks: [{ kind: "text", text: saida }],
              })),
            ),
      }),
    },
    {
      path: ["spawner", "dormir"],
      summary: "Inicia um node que não termina e sai sem esperá-lo",
      options: [{ name: "registro", description: "Arquivo que recebe o pid", type: "string" }],
      loadHeadless: async () => ({
        execute: (input, context) =>
          context.process
            .spawn("node", [
              "-e",
              "require('node:fs').writeFileSync(process.argv[1], String(process.pid)); setInterval(() => {}, 1000)",
              input.options["registro"],
            ])
            .andThen(() =>
              // Returns without waiting for the child, but only once it has recorded its pid.
              ResultAsync.fromSafePromise(recorded(input.options["registro"])).map(() => ({
                data: { iniciado: true },
                blocks: [{ kind: "text", text: "iniciado" }],
              })),
            ),
      }),
    },
    {
      path: ["spawner", "vivo"],
      summary: "Diz se o processo registrado ainda existe",
      options: [{ name: "registro", description: "Arquivo com o pid", type: "string" }],
      loadHeadless: async () => ({
        execute: (input) => {
          const pid = Number(readFileSync(input.options["registro"], "utf8"));
          return ok({ data: { vivo: alive(pid) }, blocks: [{ kind: "text", text: "ok" }] });
        },
      }),
    },
  ],
};
