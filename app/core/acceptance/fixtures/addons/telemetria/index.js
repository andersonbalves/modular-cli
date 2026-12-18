import { ResultAsync, okAsync } from "@modular-cli/sdk";

// Fixture for the observability scenarios: an addon span, a log with sensitive text and an outgoing fetch.
export default {
  id: "telemetria",
  name: "Telemetria",
  version: "1.0.0",
  apiVersion: 1,
  description: "Addon de fixture que gera telemetria",
  commands: [
    {
      path: ["telemetria", "trabalhar"],
      summary: "Cria um span e escreve um log com dados sensíveis",
      loadHeadless: async () => ({
        execute: (_input, context) => {
          context.logger.info(
            "chamando com Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2lnbmF0dXJl para ana.silva@acme.example.com",
          );
          return context.telemetry
            .span("trabalho", () => okAsync(1), { etapa: "um" })
            .map(() => ({ data: { feito: true }, blocks: [{ kind: "text", text: "feito" }] }));
        },
      }),
    },
    {
      path: ["telemetria", "buscar"],
      summary: "Faz uma chamada HTTP com fetch",
      args: [{ name: "url", description: "URL a buscar", required: true }],
      loadHeadless: async () => ({
        execute: (input) =>
          ResultAsync.fromSafePromise(fetch(String(input.args.url)).then((r) => r.status)).map(
            (status) => ({
              data: { status },
              blocks: [{ kind: "text", text: `status ${status}` }],
            }),
          ),
      }),
    },
  ],
};
