import { err, fromThrowable, match, ok, P, type Result } from "@modular-cli/sdk";

const lerNumero = (texto: string): Result<number, string> => {
  const valor = Number(texto);
  return Number.isNaN(valor) ? err(`"${texto}" não é um número`) : ok(valor);
};

export const dobro = lerNumero("21").map((valor) => valor * 2); // Ok(42)
export const invalido = lerNumero("abc").mapErr((motivo) => motivo.toUpperCase());

export const analisar = fromThrowable(JSON.parse, () => "JSON inválido");

export const descrever = (resultado: Result<number, string>): string =>
  match(resultado)
    .with({ value: P.number }, ({ value }) => `valor ${value}`)
    .otherwise((falha) => `falha ${String(falha)}`);
