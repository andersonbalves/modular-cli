import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";

export const apiPackages = ["sdk", "sdk-testing", "tui-components"] as const;

interface CommentPart {
  text: string;
}

export interface Reflection {
  id: number;
  name: string;
  kind?: number;
  type?: ReflectedType;
  flags?: { isOptional?: boolean; isRest?: boolean; isReadonly?: boolean };
  children?: Reflection[];
  signatures?: Reflection[];
  parameters?: Reflection[];
  typeParameter?: Reflection[];
  defaultValue?: string;
  default?: ReflectedType;
  comment?: {
    summary?: CommentPart[];
    blockTags?: { tag: string; content: CommentPart[] }[];
  };
}

export interface ReflectedType {
  type: string;
  name?: string;
  target?: number | ReflectedType;
  operator?: string;
  value?: unknown;
  types?: ReflectedType[];
  elements?: ReflectedType[];
  typeArguments?: ReflectedType[];
  elementType?: ReflectedType;
  declaration?: Reflection;
  objectType?: ReflectedType;
  indexType?: ReflectedType;
  checkType?: ReflectedType;
  extendsType?: ReflectedType;
  trueType?: ReflectedType;
  falseType?: ReflectedType;
  queryType?: ReflectedType;
  asserts?: boolean;
  targetType?: ReflectedType;
}

export const commentText = (parts: CommentPart[] = []) => parts.map((part) => part.text).join("");

export function signature(node: Reflection, name = node.name): string {
  const generics = node.typeParameter?.map(
    (param) =>
      param.name +
      (param.type ? ` extends ${formatType(param.type)}` : "") +
      (param.default ? ` = ${formatType(param.default)}` : ""),
  );
  const params =
    node.parameters?.map(
      (param) =>
        `${param.flags?.isRest ? "..." : ""}${param.name}${param.flags?.isOptional ? "?" : ""}: ${formatType(param.type)}`,
    ) ?? [];
  return `${name}${generics?.length ? `<${generics.join(", ")}>` : ""}(${params.join(", ")}): ${formatType(node.type)}`;
}

export function formatType(node?: ReflectedType): string {
  if (!node) return "";
  switch (node.type) {
    case "intrinsic":
    case "unknown":
      return node.name ?? "unknown";
    case "reference":
      return (
        (node.name ?? "") +
        (node.typeArguments?.length ? `<${node.typeArguments.map(formatType).join(", ")}>` : "")
      );
    case "literal":
      return JSON.stringify(node.value) ?? "undefined";
    case "array":
      return `Array<${formatType(node.elementType)}>`;
    case "tuple":
      return `[${node.elements?.map(formatType).join(", ")}]`;
    case "union":
    case "intersection":
      return `(${node.types?.map(formatType).join(node.type === "union" ? " | " : " & ")})`;
    case "typeOperator":
      return `${node.operator} ${formatType(typeof node.target === "object" ? node.target : undefined)}`;
    case "indexedAccess":
      return `${formatType(node.objectType)}[${formatType(node.indexType)}]`;
    case "query":
      return `typeof ${formatType(node.queryType)}`;
    case "conditional":
      return `${formatType(node.checkType)} extends ${formatType(node.extendsType)} ? ${formatType(node.trueType)} : ${formatType(node.falseType)}`;
    case "predicate":
      return `${node.asserts ? "asserts " : ""}${node.name}${node.targetType ? ` is ${formatType(node.targetType)}` : ""}`;
    case "reflection": {
      const decl = node.declaration;
      const members =
        decl?.children?.map(
          (child) =>
            `${child.flags?.isReadonly ? "readonly " : ""}${child.name}${child.flags?.isOptional ? "?" : ""}: ${formatType(child.type)}`,
        ) ?? [];
      return `{ ${[...members, ...(decl?.signatures?.map((item) => signature(item, "")) ?? [])].join("; ")} }`;
    }
    default:
      throw new Error(`Tipo TypeDoc não suportado: ${node.type}`);
  }
}

function visit(value: unknown, accept: (record: Record<string, unknown>) => void) {
  if (Array.isArray(value)) {
    for (const entry of value) visit(entry, accept);
  } else if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    accept(record);
    for (const entry of Object.values(record)) visit(entry, accept);
  }
}

function validateTypes(node: Reflection) {
  visit(node, (record) => {
    if (typeof record.type === "string") formatType(record as unknown as ReflectedType);
  });
}

export function referencedExports<T extends Reflection>(
  item: Reflection,
  exports: readonly T[],
): T[] {
  const targets = new Set<number>();
  visit(item, (record) => {
    if (
      record.type === "reference" &&
      typeof record.target === "number" &&
      record.target !== item.id
    )
      targets.add(record.target);
  });
  return exports.filter((entry) => targets.has(entry.id));
}

export const apiIndex = cache(async () =>
  Promise.all(
    apiPackages.map(async (name) => {
      const file = join(process.cwd(), "generated", `${name}.json`);
      try {
        const data = JSON.parse(await readFile(file, "utf8")) as { children?: Reflection[] };
        const exports = data.children;
        if (!Array.isArray(exports) || !exports.length) throw new Error("nenhuma exportação");
        const routes = new Set<string>();
        const url = `/docs/referencia/api/${name}`;
        const symbols = [];
        for (const item of exports) {
          if (
            typeof item?.name !== "string" ||
            !/^[$\w]+$/.test(item.name) ||
            !Number.isInteger(item.id)
          )
            throw new Error("exportação inválida");
          const sameName = exports.filter((entry) => entry.name === item.name);
          const slug = sameName.length > 1 ? `${item.name}-${item.kind}` : item.name;
          if (routes.has(slug)) throw new Error(`rota duplicada: ${slug}`);
          routes.add(slug);
          validateTypes(item);
          symbols.push({ ...item, slug, url: `${url}/${slug}` });
        }
        return { name, url, exports: symbols };
      } catch (error) {
        throw new Error(`Referência pública inválida em ${file}`, { cause: error });
      }
    }),
  ),
);
