import { cliError, errAsync, ResultAsync, type HeadlessModule } from "@modular-cli/sdk";
import { decodeSessions, normalizeBaseUrl } from "../../domain/sessions.js";

export const listSessionsHandler: HeadlessModule = {
  execute(_input, context) {
    const baseUrl = normalizeBaseUrl(context.config.getAddonSettings()["baseUrl"]);
    return context.auth.fetch(`${baseUrl}/v1/sessions`).andThen((response) => {
      if (!response.ok) {
        return errAsync(
          cliError.network(
            "DEVIN_API_ERROR",
            `Falha ao consultar sessões Devin (HTTP ${response.status}).`,
          ),
        );
      }
      return ResultAsync.fromPromise(response.json() as Promise<unknown>, (cause) =>
        cliError.network("DEVIN_API_ERROR", "Resposta JSON inválida da API Devin.", { cause }),
      ).map((json) => {
        const sessions = decodeSessions(json);
        return {
          data: sessions.map((s) => ({ id: s.id, status: s.status, title: s.title })),
          table: {
            columns: [
              { key: "id", header: "Sessão" },
              { key: "status", header: "Status" },
              { key: "title", header: "Título" },
            ],
            rows: sessions.map((s) => ({ id: s.id, status: s.status, title: s.title })),
          },
        };
      });
    });
  },
};
