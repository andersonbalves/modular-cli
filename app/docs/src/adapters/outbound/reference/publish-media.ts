import { cp, mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  ADDON_DEMOS,
  ADDON_GIF_NAMES,
  checkNamesMatch,
  GIF_NAMES,
  GUIDE_NAMES,
} from "../../../domain/documentation/gifs/media-check.ts";
import { parseCatalogComponents } from "../../../domain/documentation/gifs/gif-scenarios.ts";

/**
 * Check `docs/media` against the catalog and copy it into the site's static assets. Never regenerates
 * a GIF and never reads one: the build must work without `agg` (REQ-GIF-04, REQ-GIF-05).
 */
export async function publishMedia(snapshot: string, catalogJson: string): Promise<void> {
  const catalog = parseCatalogComponents(catalogJson);
  if (catalog.isErr()) throw new Error(`gif media: catalog unreadable (${catalog.error.reason})`);
  const source = join(snapshot, "docs/media");
  const files = await readdir(join(source, "components")).catch(() => [] as string[]);
  const complete = checkNamesMatch(
    catalog.value.map((component) => component.id),
    files,
    GIF_NAMES,
  );
  if (complete.isErr()) throw new Error(`gif media: ${complete.error}`);
  const addons = checkNamesMatch(
    ADDON_DEMOS,
    await readdir(join(source, "addons")).catch(() => [] as string[]),
    ADDON_GIF_NAMES,
  );
  if (addons.isErr()) throw new Error(`gif media: ${addons.error}`);
  const target = join(snapshot, "app/docs/public/generated/media");
  await mkdir(target, { recursive: true });
  await cp(source, target, { recursive: true });
}

/** Every catalog component has a guide page under `addons/componentes` and no page is orphan (REQ-GUIDE-01). */
export async function checkGuidePages(snapshot: string, catalogJson: string): Promise<void> {
  const catalog = parseCatalogComponents(catalogJson);
  if (catalog.isErr()) throw new Error(`guides: catalog unreadable (${catalog.error.reason})`);
  const files = await readdir(join(snapshot, "app/docs/content/docs/addons/componentes")).catch(
    () => [] as string[],
  );
  const complete = checkNamesMatch(
    catalog.value.map((component) => component.id),
    files,
    GUIDE_NAMES,
  );
  if (complete.isErr()) throw new Error(`guides: ${complete.error}`);
}
