import { access, readFile, rename } from "node:fs/promises";
import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import { Document, isAlias, isMap, isNode, isSeq, parseAllDocuments, visit } from "yaml";
import { writeFileAtomic } from "./atomic-write.js";

const configInvalid = (detail: string, line?: number): CliError =>
  cliError.validation(
    "CONFIG_FILE_INVALID",
    line === undefined
      ? `config.yaml inválido: ${detail}.`
      : `config.yaml inválido na linha ${line}.`,
    {
      hint:
        line === undefined
          ? "Corrija config.yaml manualmente ou use modular-cli config reset."
          : detail,
      ...(line === undefined ? {} : { details: { line } }),
    },
  );

const hasAnchorsOrAliases = (doc: Document.Parsed): boolean => {
  let found = false;
  visit(doc, {
    Node(_key, node) {
      if (isAlias(node)) {
        found = true;
        return visit.BREAK;
      }
      if (
        isNode(node) &&
        "anchor" in node &&
        typeof node.anchor === "string" &&
        node.anchor.length > 0
      ) {
        found = true;
        return visit.BREAK;
      }
      return undefined;
    },
  });
  return found;
};

/**
 * Pure targeted YAML edit using the `yaml` document API: preserves comments and ordering,
 * changes only `path`, and refuses syntax errors, anchors/aliases and multi-document files (D10, REQ-CFG-02).
 */
export const editYamlDocument = (
  source: string | undefined,
  path: readonly string[],
  value: unknown,
): Result<string, CliError> => {
  if (source === undefined || source.trim() === "") {
    const doc = new Document({});
    doc.setIn([...path], value);
    return ok(doc.toString());
  }

  const docs = parseAllDocuments(source);
  if (docs.length === 0) {
    const doc = new Document({});
    doc.setIn([...path], value);
    return ok(doc.toString());
  }
  if (docs.length > 1) {
    return err(configInvalid("arquivos YAML com múltiplos documentos não são suportados"));
  }

  const doc = docs[0]!;
  if (doc.errors.length > 0) {
    const first = doc.errors[0]!;
    const line = first.linePos?.[0]?.line;
    return err(configInvalid(first.message, line));
  }

  if (hasAnchorsOrAliases(doc)) {
    return err(configInvalid("âncoras e aliases YAML não são suportados para edição automática"));
  }

  if (doc.contents !== null && !isMap(doc.contents)) {
    return err(
      configInvalid(
        isSeq(doc.contents)
          ? "a raiz de config.yaml deve ser um mapeamento"
          : "a raiz de config.yaml deve ser um objeto YAML",
        1,
      ),
    );
  }

  const editable: Document = doc;
  if (editable.contents === null) {
    editable.contents = editable.createNode({});
  }

  editable.setIn([...path], value);
  return ok(editable.toString());
};

/** Reads `configPath`, applies a targeted comment-preserving edit, and writes atomically (D10). */
export const writeYamlSetting = async (
  configPath: string,
  path: readonly string[],
  value: unknown,
): Promise<Result<void, CliError>> => {
  let existing: string | undefined;
  try {
    existing = await readFile(configPath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      return err(
        cliError.internal("CLI_HOME_UNAVAILABLE", `Não foi possível ler ${configPath}.`, {
          cause: error,
        }),
      );
    }
  }

  const edited = editYamlDocument(existing, path, value);
  if (edited.isErr()) return err(edited.error);
  await writeFileAtomic(configPath, edited.value);
  return ok(undefined);
};

/** Moves `configPath` to a timestamped backup next to it if it exists (REQ-CFG-05). */
export const backupConfigFile = async (
  configPath: string,
  timestamp: string,
): Promise<string | undefined> => {
  try {
    await access(configPath);
  } catch {
    return undefined;
  }
  const safeStamp = timestamp.replace(/[:.]/g, "-");
  const backupPath = `${configPath}.bak.${safeStamp}`;
  await rename(configPath, backupPath);
  return backupPath;
};
