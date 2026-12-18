import {
  cliError,
  errAsync,
  ResultAsync,
  type HeadlessModule,
  type HeadlessOutput,
} from "@modular-cli/sdk";
import { decodeSessions, normalizeBaseUrl } from "../../domain/sessions.js";

export const listSessionsHandler: HeadlessModule = {
  execute(_input, context) {
    const baseUrl = normalizeBaseUrl(context.config.getAddonSettings()["baseUrl"]);
    // The API can take a while: show that the CLI is waiting (REQ-PRES-06).
    const waiting = context.ui.spinner("Consultando sessões Devin…");
    return context.auth
      .fetch(`${baseUrl}/v1/sessions`)
      .andThen((response) => {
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
        );
      })
      .map((json): HeadlessOutput => {
        waiting.stop();
        const rows = decodeSessions(json).map((s) => ({
          id: s.id,
          status: s.status,
          title: s.title,
        }));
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
      })
      .mapErr((error) => {
        waiting.fail();
        return error;
      });
  },
};
