import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describeKeys, OVERVIEW_KEYS } from "../../domain/documentation/gifs/gif-scenarios";
import { gifFileName, readGifSize } from "../../domain/documentation/gifs/gif-size";
import { PlayableGif } from "./playable-gif";

const basePath = process.env.DOCS_BASE_PATH ?? "";

/** The recorded GIF of one catalog component; nothing for symbols that are not catalog components. */
export async function ComponentDemo({ symbol }: { symbol: string }) {
  const file = gifFileName(symbol);
  const bytes = await readFile(
    join(process.cwd(), "public/generated/media/components", file),
  ).catch(() => null);
  if (!bytes) return null;
  const size = readGifSize(bytes);
  if (size.isErr()) throw new Error(`GIF inválido para ${symbol}: ${size.error}`);
  return (
    <section>
      <h2>Demonstração</h2>
      <PlayableGif
        src={`${basePath}/generated/media/components/${file}`}
        component={symbol}
        keys={describeKeys(symbol)}
        width={size.value.width}
        height={size.value.height}
      />
    </section>
  );
}

/** The overview GIF of the whole gallery, for the Showcase page. */
export async function GalleryDemo() {
  const bytes = await readFile(join(process.cwd(), "public/generated/media/gallery.gif"));
  const size = readGifSize(bytes);
  if (size.isErr()) throw new Error(`GIF inválido da galeria: ${size.error}`);
  return (
    <PlayableGif
      src={`${basePath}/generated/media/gallery.gif`}
      component="a galeria de componentes"
      keys={OVERVIEW_KEYS}
      width={size.value.width}
      height={size.value.height}
    />
  );
}
