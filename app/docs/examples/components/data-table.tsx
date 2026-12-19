import { DataTable } from "@modular-cli/tui-components";

const skills = [
  { nome: "revisao-de-codigo", versao: "1.2.0", ativa: true },
  { nome: "testes", versao: "0.9.1", ativa: false },
];

export const ListaDeSkills = () => (
  <DataTable
    columns={[
      { key: "nome", header: "Nome" },
      { key: "versao", header: "Versão" },
      { key: "ativa", header: "Ativa" },
    ]}
    rows={skills}
  />
);
