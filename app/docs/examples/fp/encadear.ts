import { cliError, err, ok, safeTry, type CliError, type Result } from "@modular-cli/sdk";

const lerNome = (texto: string): Result<string, CliError> =>
  texto.trim() === "" ? err(cliError.validation("NOME_VAZIO", "O nome está vazio.")) : ok(texto);
const buscar = (nome: string): Result<{ id: string }, CliError> =>
  nome === "fantasma"
    ? err(cliError.notFound("SKILL_NOT_FOUND", "Skill desconhecida."))
    : ok({ id: nome });

// Com andThen: cada passo só roda se o anterior foi Ok.
export const encadeado = (texto: string) =>
  lerNome(texto)
    .andThen(buscar)
    .map(({ id }) => id);

// Com safeTry: o mesmo fluxo em estilo sequencial; o primeiro Err encerra a função.
export const sequencial = (texto: string) =>
  safeTry(function* () {
    const nome = yield* lerNome(texto);
    const skill = yield* buscar(nome);
    return ok(skill.id);
  });
