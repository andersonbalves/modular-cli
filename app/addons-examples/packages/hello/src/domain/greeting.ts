import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";

export const NAME_MAX_LENGTH = 40;

export interface Greeting {
  readonly name: string;
  readonly greeting: string;
}

/** The name arrives untrusted, from the command line or from the text field. */
export const greet = (raw: unknown): Result<Greeting, CliError> => {
  const name = typeof raw === "string" ? raw.trim() : "";
  if (name === "" || name.length > NAME_MAX_LENGTH) {
    return err(
      cliError.validation("INVALID_NAME", `Informe um nome com 1 a ${NAME_MAX_LENGTH} caracteres.`),
    );
  }
  return ok({ name, greeting: `Olá, ${name}!` });
};
