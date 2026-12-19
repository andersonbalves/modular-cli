import { ComponentDemo } from "../../../../../components/reference/component-demo";
import { TuiPreviews } from "../../../../../components/reference/tui-previews";
import { ComponentProps } from "../../../../../components/reference/type-tables";
import { catalogComponents } from "../../../../../lib/catalog-components";
import { defaultOf } from "../../../../../domain/documentation/reference/type-table";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import { TypeTable } from "fumadocs-ui/components/type-table";
import { apiIndex } from "../../../../../lib/api-reference";
import {
  commentText,
  declarationText,
  describeReflection,
  referencedExports,
} from "../../../../../domain/documentation/reference/api-model";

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
  const isComponent =
    pkg.name === "tui-components" &&
    item !== undefined &&
    (await catalogComponents()).some(({ id }) => id === item.name);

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
            <pre className="api-signature">{declarationText(item)}</pre>
            {isComponent && (
              <section>
                <h2>Props</h2>
                <ComponentProps component={item.name} />
              </section>
            )}
            {pkg.name === "tui-components" && (
              <>
                <ComponentDemo symbol={item.name} />
                <TuiPreviews symbol={item.name} />
              </>
            )}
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
                      type: describeReflection(member),
                      description: commentText(
                        member.comment?.summary ?? member.signatures?.[0]?.comment?.summary,
                      ),
                      required: !member.flags?.isOptional,
                      default: defaultOf(member),
                      typeDescriptionLink:
                        typeof member.type?.target === "number"
                          ? pkg.exports.find((entry) => entry.id === member.type?.target)?.url
                          : undefined,
                    },
                  ]),
                )}
              />
            )}
            {[
              item,
              ...(item.signatures ?? []),
              ...(item.children ?? []).flatMap((child) => [child, ...(child.signatures ?? [])]),
            ].flatMap((node) =>
              (node.comment?.blockTags ?? [])
                .filter(({ tag }) => tag !== "@defaultValue")
                .map((tag, index) => (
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
