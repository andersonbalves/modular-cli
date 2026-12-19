import { StatusAlert } from "@modular-cli/tui-components";

export const Resultado = ({ falhou }: { falhou: boolean }) =>
  falhou ? (
    <StatusAlert kind="error">Não foi possível salvar a skill.</StatusAlert>
  ) : (
    <StatusAlert kind="success">Skill salva.</StatusAlert>
  );
