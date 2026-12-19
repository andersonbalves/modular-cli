import { TaskList } from "@modular-cli/tui-components";

export const Instalacao = () => (
  <TaskList
    items={[
      { text: "Baixar o pacote", status: "done" },
      { text: "Conferir a assinatura", status: "running" },
      { text: "Registrar os comandos", status: "pending" },
    ]}
  />
);
