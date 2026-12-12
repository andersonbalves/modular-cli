import type { ModuleContext } from "@modular-cli/module-api";
import type { HeadlessModule } from "@modular-cli/sdk";

export const loginHandler: HeadlessModule = {
  execute: (_input, context) =>
    (context as ModuleContext).session
      .login()
      .map((session) => ({
        message: `Sessão iniciada para ${session.userName}.`,
        data: { ...session },
      })),
};
export const logoutHandler: HeadlessModule = {
  execute: (_input, context) =>
    (context as ModuleContext).session
      .logout()
      .map((existed) => ({
        message: existed ? "Sessão encerrada." : "Não havia sessão ativa.",
        data: { loggedOut: existed },
      })),
};
export const statusHandler: HeadlessModule = {
  execute: (_input, context) =>
    (context as ModuleContext).session
      .status()
      .map((status) => ({
        message: status.authenticated
          ? `Sessão ativa: ${status.userName}.`
          : "Nenhuma sessão ativa. Execute modular-cli login.",
        data: { ...status },
      })),
};
