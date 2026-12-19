import { err, ok, type Result } from "neverthrow";
import {
  commentText,
  describeReflection,
  referencedExports,
  type ReflectedType,
  type Reflection,
} from "./api-model";

/** The part of a normalized package the tables read (REQ-GUIDE-03). */
export interface TypeTableApi {
  readonly exports: readonly (Reflection & { url: string })[];
}

export interface TypeTableRow {
  readonly name: string;
  readonly type: string;
  readonly required: boolean;
  readonly description: string;
  readonly default?: string;
  readonly link?: string;
}

export type TypeTableError =
  | { readonly type: "unknown-export"; readonly name: string }
  | { readonly type: "no-properties"; readonly name: string }
  | {
      readonly type: "missing-descriptions";
      readonly name: string;
      readonly properties: readonly string[];
    };

export interface TypeTableOptions {
  /** For a discriminated union: the member whose `kind` property is this literal. */
  readonly kind?: string;
}

const kindOf = (members: readonly Reflection[]) =>
  members.find((member) => member.name === "kind")?.type?.value;

/** The properties a type describes, following at most one reference to another export. */
function propertiesOfType(
  type: ReflectedType | undefined,
  api: TypeTableApi,
  options: TypeTableOptions,
  follow: boolean,
): readonly Reflection[] | undefined {
  if (!type) return undefined;
  if (type.type === "reflection" && type.declaration)
    return propertiesOf(type.declaration, api, options, follow);
  if (type.type === "reference" && typeof type.target === "number" && follow) {
    const target = api.exports.find((entry) => entry.id === type.target);
    return target ? propertiesOf(target, api, options, false) : undefined;
  }
  if (type.type === "union" && options.kind !== undefined)
    return type.types
      ?.map((member) => propertiesOfType(member, api, {}, follow))
      .find((members) => members !== undefined && kindOf(members) === options.kind);
  return undefined;
}

function propertiesOf(
  node: Reflection,
  api: TypeTableApi,
  options: TypeTableOptions,
  follow: boolean,
): readonly Reflection[] | undefined {
  if (node.children?.length) return node.children;
  // A component: its props are the type of the first parameter of its first signature.
  const call = node.signatures?.[0] ?? node.type?.declaration?.signatures?.[0];
  if (call) {
    const props = call.parameters?.[0];
    // A component without parameters takes no props: an empty table, not an error.
    return props ? propertiesOfType(props.type, api, options, follow) : [];
  }
  return propertiesOfType(node.type, api, options, follow);
}

const descriptionOf = (member: Reflection) =>
  commentText(member.comment?.summary ?? member.signatures?.[0]?.comment?.summary).trim();

/** A member's default: its `@defaultValue` tag, else the value TypeDoc inferred. */
export const defaultOf = (member: Reflection) => {
  const tag = member.comment?.blockTags?.find(({ tag: name }) => name === "@defaultValue");
  if (!tag) return member.defaultValue;
  // TypeDoc wraps a default without backticks in a fenced block: keep only its text.
  const text = commentText(tag.content).trim();
  const fenced = /^```\w*\n([\s\S]*?)\n?```$/.exec(text);
  return (fenced?.[1] ?? text).replaceAll("`", "").trim();
};

const lineOf = (member: Reflection) => member.sources?.[0]?.line ?? 0;

/** One row per property of an export, in source order (REQ-GUIDE-03, REQ-GUIDE-04). */
export function typeTableRows(
  api: TypeTableApi,
  name: string,
  options: TypeTableOptions = {},
): Result<TypeTableRow[], TypeTableError> {
  const candidates = api.exports.filter((entry) => entry.name === name);
  if (!candidates.length) return err({ type: "unknown-export", name });
  const members = candidates
    .map((entry) => propertiesOf(entry, api, options, true))
    .find((found) => found !== undefined);
  if (!members) return err({ type: "no-properties", name });
  const missing = members.filter((member) => !descriptionOf(member)).map(({ name: n }) => n);
  if (missing.length) return err({ type: "missing-descriptions", name, properties: missing });
  return ok(
    [...members]
      .sort((a, b) => lineOf(a) - lineOf(b))
      .map((member) => {
        const value = defaultOf(member);
        const link = referencedExports(member, api.exports)[0]?.url;
        return {
          name: member.name,
          type: describeReflection(member),
          required: !member.flags?.isOptional,
          description: descriptionOf(member),
          ...(value === undefined ? {} : { default: value }),
          ...(link === undefined ? {} : { link }),
        };
      }),
  );
}

export function typeTableErrorMessage(error: TypeTableError): string {
  switch (error.type) {
    case "unknown-export":
      return `Tabela de tipos: a exportação "${error.name}" não existe.`;
    case "no-properties":
      return `Tabela de tipos: "${error.name}" não tem propriedades para listar.`;
    case "missing-descriptions":
      return `Tabela de tipos: "${error.name}" tem propriedades sem descrição TSDoc: ${error.properties.join(", ")}.`;
  }
}
