import { ok, type HeadlessModule } from "@modular-cli/sdk";

type Ajustes = { readonly baseUrl?: string };

export const mostrarAjustes: HeadlessModule = {
  execute(_input, { config }) {
    const ajustes = config.getAddonSettings<Ajustes>();
    const token = config.getEnv("SKILLS_TOKEN"); // undefined quando a variável não foi concedida
    return ok({
      data: {
        baseUrl: ajustes.baseUrl ?? "https://skills.exemplo.dev",
        temToken: token !== undefined,
        diretorio: config.getCwd(),
        tema: config.getCliSettings().theme,
      },
    });
  },
};
