import { cliError, fromPromise, type CliError, type ResultAsync } from "@modular-cli/sdk";

declare const baixarCatalogo: () => Promise<string[]>;

export const catalogo = (): ResultAsync<string[], CliError> =>
  fromPromise(baixarCatalogo(), (causa) =>
    cliError.network("CATALOGO_INDISPONIVEL", "Não foi possível baixar o catálogo.", {
      cause: causa,
      hint: "Verifique sua conexão.",
    }),
  );
