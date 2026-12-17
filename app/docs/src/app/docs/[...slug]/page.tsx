import Link from "next/link";
import defaultMdxComponents from "fumadocs-ui/mdx";
import { notFound } from "next/navigation";
import { CommandIndex } from "../../../components/reference/command-index";
import { Terminal } from "../../../components/terminal/terminal";
import { Mermaid } from "../../../components/mermaid/mermaid";
import { source } from "../../../lib/source";

export function generateStaticParams() {
  return source.generateParams();
}

export default async function DocPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const page = source.getPage(slug);
  if (!page) notFound();
  const { body: Body } = await page.data.load();
  const related = source.getPages().filter((item) => item.slugs[0] === slug[0]);
  return (
    <div className="doc-layout">
      <aside>
        <nav aria-label={`Navegação de ${slug[0]}`}>
          <ul>
            {related.map((item) => (
              <li key={item.url}>
                <Link href={item.url} aria-current={item.url === page.url ? "page" : undefined}>
                  {item.data.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <article>
        <h1>{page.data.title}</h1>
        <Body components={{ ...defaultMdxComponents, Mermaid, Terminal, CommandIndex }} />
      </article>
    </div>
  );
}
