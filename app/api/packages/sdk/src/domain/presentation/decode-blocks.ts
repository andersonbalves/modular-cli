import { err, ok, type Result } from "neverthrow";
import type { CliError } from "../errors/cli-error.js";
import { sdkErrors } from "../errors/error-codes.js";
import {
  BLOCK_KINDS,
  MAX_SECTION_DEPTH,
  STATUS_BLOCK_LEVELS,
  TEXT_TONES,
  type Block,
  type KeyValueEntry,
  type TableBlockColumn,
  type TableCell,
  type TreeBlockNode,
} from "./block.js";

/** The first thing wrong with the output; thrown only inside this file and caught by `decodeBlocks`. */
class Invalid extends Error {}

type Dict = Readonly<Record<string, unknown>>;

const fail = (path: string, message: string): never => {
  throw new Invalid(`${path}: ${message}`);
};

const asRecord = (value: unknown, path: string): Dict =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Dict)
    : fail(path, "deve ser um objeto");

const asList = (value: unknown, path: string): readonly unknown[] =>
  Array.isArray(value) ? (value as readonly unknown[]) : fail(path, "deve ser uma lista");

const asString = (value: unknown, path: string): string =>
  typeof value === "string" ? value : fail(path, "deve ser texto");

const optional = <T>(
  record: Dict,
  key: string,
  path: string,
  check: (value: unknown, at: string) => T,
): { [K in string]?: T } => {
  const value = record[key];
  return value === undefined ? {} : { [key]: check(value, `${path}.${key}`) };
};

const oneOf =
  <T extends string>(allowed: readonly T[]) =>
  (value: unknown, path: string): T =>
    typeof value === "string" && (allowed as readonly string[]).includes(value)
      ? (value as T)
      : fail(path, `deve ser ${allowed.map((item) => `"${item}"`).join(", ")}`);

const asBoolean = (value: unknown, path: string): boolean =>
  typeof value === "boolean" ? value : fail(path, "deve ser booleano");

const asCell = (value: unknown, path: string): TableCell =>
  value === null ||
  typeof value === "string" ||
  typeof value === "boolean" ||
  (typeof value === "number" && Number.isFinite(value))
    ? value
    : fail(path, "deve ser texto, número finito, booleano ou nulo");

const mapList = <T>(
  value: unknown,
  path: string,
  each: (item: unknown, at: string) => T,
): readonly T[] => asList(value, path).map((item, index) => each(item, `${path}[${index}]`));

const decodeColumn = (value: unknown, path: string): TableBlockColumn => {
  const record = asRecord(value, path);
  const key = asString(record["key"], `${path}.key`);
  if (key === "") fail(`${path}.key`, "não pode ser vazia");
  const width = record["width"];
  if (width !== undefined && !(typeof width === "number" && Number.isFinite(width) && width > 0)) {
    fail(`${path}.width`, "deve ser um número positivo");
  }
  return {
    key,
    header: asString(record["header"], `${path}.header`),
    ...(typeof width === "number" ? { width } : {}),
  };
};

const decodeTable = (record: Dict, path: string): Block => {
  const columns = mapList(record["columns"], `${path}.columns`, decodeColumn);
  const keys = new Set<string>();
  columns.forEach((column, index) => {
    if (keys.has(column.key))
      fail(`${path}.columns[${index}].key`, `a chave "${column.key}" está duplicada`);
    keys.add(column.key);
  });
  const rows = mapList(record["rows"], `${path}.rows`, (row, at) => {
    const cells = asRecord(row, at);
    return Object.fromEntries(
      Object.keys(cells).map((key) => {
        if (!keys.has(key)) fail(at, `a chave "${key}" não é uma coluna`);
        return [key, asCell(cells[key], `${at}.${key}`)];
      }),
    );
  });
  return { kind: "table", columns, rows };
};

const decodeNode = (value: unknown, path: string): TreeBlockNode => {
  const record = asRecord(value, path);
  const label = asString(record["label"], `${path}.label`);
  return record["children"] === undefined
    ? { label }
    : { label, children: mapList(record["children"], `${path}.children`, decodeNode) };
};

const decodeEntry = (value: unknown, path: string): KeyValueEntry => {
  const record = asRecord(value, path);
  return {
    key: asString(record["key"], `${path}.key`),
    value: asString(record["value"], `${path}.value`),
  };
};

const decodeBlock = (value: unknown, path: string, sections: number): Block => {
  const record = asRecord(value, path);
  const kind = record["kind"];
  if (typeof kind !== "string" || !(BLOCK_KINDS as readonly string[]).includes(kind)) {
    return fail(`${path}.kind`, `${JSON.stringify(kind)} não está no vocabulário`);
  }
  switch (kind as (typeof BLOCK_KINDS)[number]) {
    case "status":
      return {
        kind: "status",
        level: oneOf(STATUS_BLOCK_LEVELS)(record["level"], `${path}.level`),
        text: asString(record["text"], `${path}.text`),
      };
    case "text":
      return {
        kind: "text",
        text: asString(record["text"], `${path}.text`),
        ...optional(record, "tone", path, oneOf(TEXT_TONES)),
      };
    case "table":
      return decodeTable(record, path);
    case "tree":
      return { kind: "tree", nodes: mapList(record["nodes"], `${path}.nodes`, decodeNode) };
    case "keyValue":
      return {
        kind: "keyValue",
        entries: mapList(record["entries"], `${path}.entries`, decodeEntry),
      };
    case "section": {
      if (sections >= MAX_SECTION_DEPTH) {
        return fail(path, `seções aninhadas além de ${MAX_SECTION_DEPTH} níveis`);
      }
      return {
        kind: "section",
        title: asString(record["title"], `${path}.title`),
        blocks: mapList(record["blocks"], `${path}.blocks`, (inner, at) =>
          decodeBlock(inner, at, sections + 1),
        ),
      };
    }
    case "list":
      return {
        kind: "list",
        items: mapList(record["items"], `${path}.items`, asString),
        ...optional(record, "ordered", path, asBoolean),
      };
    case "code":
      return {
        kind: "code",
        text: asString(record["text"], `${path}.text`),
        ...optional(record, "language", path, asString),
      };
  }
};

/**
 * Validates what a headless handler returned as `blocks` against the closed vocabulary and returns a
 * clean copy (REQ-PRES-01, REQ-PRES-03). Total: any input, even a hostile one, ends in a `Result`; a
 * failure is `INTERNAL/INVALID_ADDON_OUTPUT` naming the addon, with the first issue in `details.issue`.
 */
export const decodeBlocks = (
  input: unknown,
  addonId: string,
): Result<readonly Block[], CliError> => {
  try {
    return ok(mapList(input, "blocks", (block, path) => decodeBlock(block, path, 0)));
  } catch (error) {
    const issue =
      error instanceof Invalid ? error.message : "blocks: estrutura ilegível ou profunda demais";
    return err(sdkErrors.invalidAddonOutput(addonId, issue));
  }
};
