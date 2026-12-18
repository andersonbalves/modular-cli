import type { ModuleHeadlessContext } from "@modular-cli/module-api";
import type { HeadlessModule, HeadlessOutput } from "@modular-cli/sdk";

export const loginHandler: HeadlessModule = {
  execute: (_input, context) => {
    const { session, ui } = context as ModuleHeadlessContext;
    // The browser flow can take a while: show that the CLI is waiting (REQ-PRES-06).
    const waiting = ui.spinner("Aguardando a autenticação no navegador…");
    return session
      .login()
      .map((opened): HeadlessOutput => {
        waiting.succeed(`Sessão iniciada para ${opened.userName}.`);
        return {
          data: { ...opened },
          blocks: [
            { kind: "status", level: "success", text: `Sessão iniciada para ${opened.userName}.` },
          ],
        };
      })
      .mapErr((error) => {
        waiting.fail();
        return error;
      });
  },
};
export const logoutHandler: HeadlessModule = {
  execute: (_input, context) =>
    (context as ModuleHeadlessContext).session.logout().map((existed): HeadlessOutput => ({
      data: { loggedOut: existed },
      blocks: [
        existed
          ? { kind: "status", level: "success", text: "Sessão encerrada." }
          : { kind: "status", level: "info", text: "Não havia sessão ativa." },
      ],
    })),
};
export const statusHandler: HeadlessModule = {
  execute: (_input, context) =>
    (context as ModuleHeadlessContext).session.status().map((status): HeadlessOutput => ({
      data: { ...status },
      blocks: [
        status.authenticated
          ? { kind: "status", level: "success", text: `Sessão ativa: ${status.userName}.` }
          : {
              kind: "status",
              level: "info",
              text: "Nenhuma sessão ativa. Execute modular-cli login.",
            },
      ],
    })),
};
