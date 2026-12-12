import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import { validRange } from "semver";
import validatePackageName from "validate-npm-package-name";

export type InstallSpec =
  | { readonly kind: "registry"; readonly name: string; readonly selector: string }
  | { readonly kind: "tarball"; readonly path: string };

/** Parse only registry packages and local tarballs; never resolve a path or contact npm. */
export const parseInstallSpec = (input: string): Result<InstallSpec, CliError> => {
  const invalid = (): Result<InstallSpec, CliError> =>
    err(
      cliError.validation(
        "INVALID_INSTALL_SPEC",
        `Especificação de instalação inválida: ${input}.`,
        {
          hint: "Para diretórios locais use MODULAR_CLI_DEV_ADDONS.",
        },
      ),
    );

  if (input.includes("\0") || /^[^/\\]+@[^/\\]+:/.test(input)) return invalid();
  if (input.endsWith(".tgz") && !input.includes("://") && !input.startsWith("file:")) {
    return ok({ kind: "tarball", path: input });
  }
  const separator = input.indexOf("@", input.startsWith("@") ? 1 : 0);
  const name = separator < 0 ? input : input.slice(0, separator);
  const selector = separator < 0 ? "*" : input.slice(separator + 1);
  if (
    !validatePackageName(name).validForNewPackages ||
    selector.length === 0 ||
    (validRange(selector) === null && !/^[a-zA-Z][a-zA-Z0-9._-]*$/.test(selector))
  ) {
    return invalid();
  }
  return ok({ kind: "registry", name, selector });
};
