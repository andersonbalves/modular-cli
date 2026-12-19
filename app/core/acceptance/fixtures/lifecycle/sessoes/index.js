import { cliError, errAsync, ResultAsync } from "@modular-cli/sdk";

// Official addon (in the test catalog) that lists sessions from the Devin stub with `auth.fetch`:
// covers the session, refresh, audience and trace propagation features (REQ-EXEC-05, REQ-AUTH-05/06, REQ-PROP-*).
const baseUrlOf = (raw) =>
  typeof raw === "string" && raw.trim() !== ""
    ? raw.trim().replace(/\/$/, "")
    : "http://localhost:48086";

const decodeSessions = (raw) =>
  Array.isArray(raw)
    ? raw.flatMap((item) =>
        item !== null &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.status === "string"
          ? [
              {
                id: item.id,
                status: item.status,
                title: typeof item.title === "string" ? item.title : item.id,
              },
            ]
          : [],
      )
    : [];

export default {
  id: "sessoes",
  name: "Sessões",
  version: "1.0.0",
  apiVersion: 1,
  description: "Lista sessões do stub Devin com auth.fetch",
  commandPrefix: "sessoes",
  permissions: { auth: true },
  configFields: [{ key: "baseUrl", description: "URL base da API de sessões", type: "string" }],
  commands: [
    {
      path: ["sessoes", "listar"],
      summary: "Lista as sessões",
      loadHeadless: async () => ({
        execute: (_input, context) => {
          const baseUrl = baseUrlOf(context.config.getAddonSettings()["baseUrl"]);
          return context.auth
            .fetch(`${baseUrl}/v1/sessions`)
            .andThen((response) =>
              response.ok
                ? ResultAsync.fromPromise(response.json(), (cause) =>
                    cliError.network("SESSIONS_API_ERROR", "Resposta JSON inválida.", { cause }),
                  )
                : errAsync(
                    cliError.network(
                      "SESSIONS_API_ERROR",
                      `Falha ao consultar sessões (HTTP ${response.status}).`,
                    ),
                  ),
            )
            .map((json) => {
              const rows = decodeSessions(json);
              return {
                data: rows,
                blocks: [
                  {
                    kind: "table",
                    columns: [
                      { key: "id", header: "Sessão" },
                      { key: "status", header: "Status" },
                      { key: "title", header: "Título" },
                    ],
                    rows,
                  },
                ],
              };
            });
        },
      }),
    },
  ],
};
