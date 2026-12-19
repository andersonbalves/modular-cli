import { decodeSync, type CliError, type Result } from "@modular-cli/sdk";
import { z } from "zod";

const Entrada = z.strictObject({ nome: z.string().min(1), tag: z.string().optional() });
export type Entrada = z.infer<typeof Entrada>;

// A borda decodifica uma vez; daqui em diante o código confia nos tipos.
export const lerEntrada = (args: Readonly<Record<string, unknown>>): Result<Entrada, CliError> =>
  decodeSync(Entrada, args);
