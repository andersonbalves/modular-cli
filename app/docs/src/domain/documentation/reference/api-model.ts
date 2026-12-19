export const apiPackages = ["sdk", "sdk-testing", "tui-components", "agent-client"] as const;

interface CommentPart {
  text: string;
}

export interface Reflection {
  id: number;
  name: string;
  kind?: number;
  variant?: string;
  target?: number;
  indexSignatures?: Reflection[];
  extendedTypes?: ReflectedType[];
  type?: ReflectedType;
  flags?: { isOptional?: boolean; isRest?: boolean; isReadonly?: boolean };
  children?: Reflection[];
  signatures?: Reflection[];
  parameters?: Reflection[];
  typeParameter?: Reflection[];
  defaultValue?: string;
  default?: ReflectedType;
  sources?: { line: number }[];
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
      return `${formatType(node.elementType)}[]`;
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

export function normalizeApi(name: (typeof apiPackages)[number], input: unknown) {
  if (
    input === null ||
    typeof input !== "object" ||
    !("children" in input) ||
    !Array.isArray(input.children) ||
    !input.children.length
  )
    throw new Error("nenhuma exportação");
  const declarations = new Map<number, Reflection>();
  visit(input, (record) => {
    if (typeof record.id !== "number" || typeof record.variant !== "string") return;
    if (declarations.has(record.id)) throw new Error(`ID duplicado: ${record.id}`);
    declarations.set(record.id, record as unknown as Reflection);
  });
  const exports = input.children as Reflection[];
  const routes = new Set<string>();
  const url = `/docs/referencia/api/${name}`;
  const symbols = exports.map((item) => {
    if (typeof item?.name !== "string" || !/^[$\w]+$/.test(item.name) || !Number.isInteger(item.id))
      throw new Error("exportação inválida");
    const sameName = exports.filter((entry) => entry.name === item.name);
    const slug = sameName.length > 1 ? `${item.name}-${item.kind}` : item.name;
    if (routes.has(slug)) throw new Error(`rota duplicada: ${slug}`);
    routes.add(slug);
    const target =
      item.variant === "reference" && item.target !== undefined
        ? declarations.get(item.target)
        : item;
    if (!target || target.variant === "reference")
      throw new Error(`reexportação inválida: ${item.name}`);
    validateTypes(target);
    return { ...target, name: item.name, id: item.id, slug, url: `${url}/${slug}` };
  });
  return { name, url, exports: symbols };
}

export function describeReflection(node: Reflection): string {
  if (node.signatures?.length)
    return node.signatures.map((item) => signature(item, node.name)).join("\n");
  if (node.type) return formatType(node.type);
  if (node.children?.length)
    return `{ ${node.children.map((member) => `${member.name}: ${describeReflection(member)}`).join("; ")} }`;
  return node.defaultValue ?? node.name;
}

export function declarationText(node: Reflection): string {
  if (node.signatures?.length) return describeReflection(node);
  const generics =
    node.typeParameter?.map(
      (item) =>
        item.name +
        (item.type ? ` extends ${formatType(item.type)}` : "") +
        (item.default ? ` = ${formatType(item.default)}` : ""),
    ) ?? [];
  const name = node.name + (generics.length > 0 ? `<${generics.join(", ")}>` : "");
  const bases = node.extendedTypes?.length
    ? ` extends ${node.extendedTypes.map(formatType).join(", ")}`
    : "";
  const kind =
    node.kind === 128
      ? "class "
      : node.kind === 256
        ? "interface "
        : node.kind === 2097152
          ? "type "
          : "";
  if (node.type)
    return `${kind}${name}${node.kind === 2097152 ? " = " : ": "}${formatType(node.type)}`;
  const indexes = node.indexSignatures?.map((item) => signature(item, "[]")).join("\n");
  return `${kind}${name}${bases}${indexes ? "\n" + indexes : ""}`;
}
