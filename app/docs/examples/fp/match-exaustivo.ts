import { match } from "@modular-cli/sdk";

type Estado =
  | { readonly tipo: "instalada"; readonly versao: string }
  | { readonly tipo: "ausente" }
  | { readonly tipo: "desatualizada"; readonly de: string; readonly para: string };

// Se alguém adicionar um estado, esta função deixa de compilar até tratá-lo.
export const rotulo = (estado: Estado): string =>
  match(estado)
    .with({ tipo: "instalada" }, ({ versao }) => `instalada (${versao})`)
    .with({ tipo: "ausente" }, () => "não instalada")
    .with({ tipo: "desatualizada" }, ({ de, para }) => `${de} → ${para}`)
    .exhaustive();
