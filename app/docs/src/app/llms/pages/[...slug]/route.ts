import { agentPage } from "../../../../lib/agent-docs";
import { source } from "../../../../lib/source";

export const dynamic = "force-static";
export function generateStaticParams() {
  return source
    .getPages()
    .map((page) => ({ slug: [...page.slugs.slice(0, -1), `${page.slugs.at(-1)}.md`] }));
}
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string[] }> }) {
  const slug = (await params).slug;
  if (!slug.at(-1)?.endsWith(".md")) return new Response("Not found", { status: 404 });
  const page = source.getPage([...slug.slice(0, -1), slug.at(-1)!.slice(0, -3)]);
  if (!page) return new Response("Not found", { status: 404 });
  return new Response(await agentPage(page), {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
