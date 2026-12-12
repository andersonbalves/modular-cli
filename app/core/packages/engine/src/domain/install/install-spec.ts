import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import { validRange } from "semver";

export type InstallSpec =
  | { readonly kind: "registry"; readonly name: string; readonly selector: string }
  | { readonly kind: "tarball"; readonly path: string };

const PACKAGE_NAME_PATTERN = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const DIST_TAG_PATTERN = /^[a-zA-Z][a-zA-Z0-9._-]*$/;

/** Parses an addon install spec into either a registry package+selector or a local `.tgz` path (REQ-INST-01). */
export const parseInstallSpec = (input: string): Result<InstallSpec, CliError> => {
  const invalid = (): Result<InstallSpec, CliError> =>
    err(
      cliError.validation(
        "INVALID_INSTALL_SPEC",
        `Especificação de instalação inválida: ${input}.`,
        { hint: "Para diretórios locais use MODULAR_CLI_DEV_ADDONS." },
      ),
    );

  if (input.length === 0 || input.includes("\0") || /^[^/\\]+@[^/\\]+:/.test(input)) {
    return invalid();
  }
  if (input.endsWith(".tgz") && !input.includes("://") && !input.startsWith("file:")) {
    return ok({ kind: "tarball", path: input });
  }
  const separator = input.indexOf("@", input.startsWith("@") ? 1 : 0);
  const name = separator < 0 ? input : input.slice(0, separator);
  const selector = separator < 0 ? "*" : input.slice(separator + 1);
  if (
    !PACKAGE_NAME_PATTERN.test(name) ||
    name.length > 214 ||
    selector.length === 0 ||
    (validRange(selector) === null && !DIST_TAG_PATTERN.test(selector))
  ) {
    return invalid();
  }
  return ok({ kind: "registry", name, selector });
};
