import { cliError, err, type HeadlessModule } from "@modular-cli/sdk";

export const perfil: HeadlessModule = {
  execute: (_input, { auth }) =>
    auth.withSession(
      (sessao) =>
        auth.fetch(`https://api.exemplo.dev/usuarios/${sessao.userId}`).map((resposta) => ({
          data: { usuario: sessao.userName, status: resposta.status },
        })),
      { scopes: ["perfil:ler"] },
    ),
};

// Um status HTTP de erro chega como Ok(Response): quem chama decide o que ele significa.
export const exigeSucesso: HeadlessModule = {
  execute: (_input, { auth }) =>
    auth
      .fetch("https://api.exemplo.dev/skills")
      .andThen((resposta) =>
        resposta.ok
          ? auth.getSession().map(() => ({ data: { ok: true } }))
          : err(cliError.network("SKILLS_HTTP", `O catálogo respondeu ${resposta.status}.`)),
      ),
};
