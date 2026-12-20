import defaultMdxComponents from "fumadocs-ui/mdx";
import { DocsBody, DocsDescription, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import { notFound } from "next/navigation";
import { CommandIndex } from "../../../components/reference/command-index";
import { DevinDemo, GalleryDemo } from "../../../components/reference/component-demo";
import { ApiTypeTable, ComponentProps } from "../../../components/reference/type-tables";
import { ExampleCode } from "../../../components/reference/example-code";
import { ComponentDemo } from "../../../components/reference/component-demo";
import { ComponentCatalog } from "../../../components/reference/component-catalog";
import { Terminal } from "../../../components/terminal/terminal";
import { Mermaid } from "../../../components/mermaid/mermaid";
import { ModuleNavigation } from "../../../components/module/module-navigation";
import { Tab, Tabs } from "fumadocs-ui/components/tabs";
import { Callout } from "fumadocs-ui/components/callout";
import { Steps, Step } from "fumadocs-ui/components/steps";
import { File, Files, Folder } from "fumadocs-ui/components/files";
import { source } from "../../../lib/source";
import { markdownUrl } from "../../../lib/agent-docs";
import { CopySource } from "../../../components/copy-source";

export function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string[] }> }) {
  const page = source.getPage((await params).slug);
  if (!page) notFound();
  return { title: `${page.data.title} · modular-cli`, description: page.data.description };
}

export default async function DocPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const page = source.getPage(slug);
  if (!page) notFound();
  const { body: Body, toc } = await page.data.load();
  return (
    <DocsPage toc={toc}>
      <DocsTitle>{page.data.title}</DocsTitle>
      {page.data.description && <DocsDescription>{page.data.description}</DocsDescription>}
      <CopySource href={markdownUrl(page)} />
      <DocsBody>
        <Body
          components={{
            ...defaultMdxComponents,
            Mermaid,
            Terminal,
            CommandIndex,
            GalleryDemo,
            DevinDemo,
            ApiTypeTable,
            ComponentProps,
            ComponentDemo,
            ComponentCatalog,
            ExampleCode,
            ModuleNavigation,
            Tab,
            Tabs,
            Callout,
            Steps,
            Step,
            File,
            Files,
            Folder,
          }}
        />
      </DocsBody>
    </DocsPage>
  );
}
