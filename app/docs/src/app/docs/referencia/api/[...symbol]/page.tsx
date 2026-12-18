import { TuiPreviews } from "../../../../../components/reference/tui-previews";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import { TypeTable } from "fumadocs-ui/components/type-table";
import {
  apiIndex,
  commentText,
  formatType,
  referencedExports,
  signature,
} from "../../../../../lib/api-reference";

export async function generateStaticParams() {
  return (await apiIndex()).flatMap((pkg) => [
    { symbol: [pkg.name] },
    ...pkg.exports.map((item) => ({ symbol: [pkg.name, item.slug] })),
  ]);
}

export default async function ApiPage({ params }: { params: Promise<{ symbol: string[] }> }) {
  const {
    symbol: [packageName, name],
  } = await params;
  const pkg = (await apiIndex()).find((entry) => entry.name === packageName);
  if (!pkg) notFound();
  const item = pkg.exports.find((entry) => entry.slug === name);
  if (name && !item) notFound();
  const related = item ? referencedExports(item, pkg.exports) : [];

  return (
    <DocsPage toc={[]}>
      <DocsTitle>{item?.name ?? pkg.name}</DocsTitle>
      <DocsDescription>{commentText(item?.comment?.summary)}</DocsDescription>
      <DocsBody>
        {item ? (
          <>
            <p>
              <Link href={pkg.url}>{pkg.name}</Link>
            </p>
            <pre>
              {(
                item.signatures?.map((node) => signature(node, item.name)) ?? [
                  item.type ? `${item.name}: ${formatType(item.type)}` : item.name,
                ]
              ).join("\n")}
            </pre>
            {pkg.name === "tui-components" && <TuiPreviews symbol={item.name} />}
            {!!related.length && (
              <section>
                <h2>Tipos relacionados</h2>
                <ul>
                  {related.map((entry) => (
                    <li key={entry.url}>
                      <Link href={entry.url}>{entry.name}</Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {!!item.children?.length && (
              <TypeTable
                type={Object.fromEntries(
                  item.children.map((member) => [
                    member.name,
                    {
                      type: formatType(member.type),
                      description: commentText(member.comment?.summary),
                      required: !member.flags?.isOptional,
                      default: member.defaultValue,
                      typeDescriptionLink:
                        typeof member.type?.target === "number"
                          ? pkg.exports.find((entry) => entry.id === member.type?.target)?.url
                          : undefined,
                    },
                  ]),
                )}
              />
            )}
            {[item, ...(item.signatures ?? [])].flatMap((node) =>
              (node.comment?.blockTags ?? []).map((tag, index) => (
                <section key={`${node.id}-${index}`}>
                  <h2>{tag.tag === "@example" ? "Exemplo" : tag.tag}</h2>
                  {tag.tag === "@example" ? (
                    <pre>{commentText(tag.content)}</pre>
                  ) : (
                    <p>{commentText(tag.content)}</p>
                  )}
                </section>
              )),
            )}
          </>
        ) : (
          <ul>
            {pkg.exports.map((entry) => (
              <li key={entry.url}>
                <Link href={entry.url}>{entry.name}</Link>
              </li>
            ))}
          </ul>
        )}
      </DocsBody>
    </DocsPage>
  );
}
