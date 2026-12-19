import { readdir, readFile, stat } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";

/** Check links and local assets in the completed export before it can replace the previous site. */
export async function checkLinks(root: string, basePath: string): Promise<void> {
  root = resolve(root);
  const errors: string[] = [];
  const exists = new Map<string, boolean>();
  const anchors = new Map<string, Set<string>>();
  const walk = async (directory: string): Promise<string[]> => {
    const entries = await readdir(directory, { withFileTypes: true });
    const parts = await Promise.all(
      entries.map(async (entry) => {
        const path = join(directory, entry.name);
        if (entry.isDirectory()) return walk(path);
        return entry.isFile() && entry.name.endsWith(".html") ? [path] : [];
      }),
    );
    return parts.flat();
  };
  const checkFile = async (file: string): Promise<boolean> => {
    if (!exists.has(file))
      exists.set(
        file,
        await stat(file)
          .then((value) => value.isFile())
          .catch(() => false),
      );
    return exists.get(file) ?? false;
  };
  const htmlFiles = await walk(root);
  if (!htmlFiles.length) throw new Error("link check: no exported HTML found");
  for (const file of htmlFiles) {
    const html = await readFile(file, "utf8");
    const documentPath = `/${relative(root, file).split(sep).join("/")}`;
    const documentUrl = new URL(`${basePath}${documentPath}`, "http://docs.local");
    // React 19 hoists `<style href="key" precedence>`: the href is a deduplication key, not a link.
    const references = [...html.matchAll(/<([a-z][\w-]*)\b([^>]*)>/gi)]
      .filter((tag) => tag[1]?.toLowerCase() !== "style")
      .flatMap((tag) => [...(tag[2] ?? "").matchAll(/\b(?:href|src)\s*=\s*["']([^"']+)["']/gi)]);
    for (const match of references) {
      const raw = (match[1] ?? "").replaceAll("&amp;", "&");
      let url: URL;
      try {
        url = new URL(raw, documentUrl);
      } catch {
        errors.push(`${documentPath}: invalid link`);
        continue;
      }
      if (url.origin !== documentUrl.origin || !["http:", "https:"].includes(url.protocol))
        continue;
      if (basePath && url.pathname !== basePath && !url.pathname.startsWith(`${basePath}/`)) {
        errors.push(`${documentPath}: link outside base path ${url.pathname}`);
        continue;
      }
      let pathname: string;
      try {
        pathname = decodeURIComponent(url.pathname.slice(basePath.length));
      } catch {
        errors.push(`${documentPath}: invalid encoding`);
        continue;
      }
      let target = resolve(root, "." + pathname);
      if (target !== root && !target.startsWith(root + sep)) {
        errors.push(`${documentPath}: invalid path`);
        continue;
      }
      const metadata = await stat(target).catch(() => null);
      if (metadata?.isDirectory()) target = join(target, "index.html");
      if (!(await checkFile(target))) {
        errors.push(`${documentPath}: missing ${url.pathname}`);
        continue;
      }
      if (url.hash && target.endsWith(".html")) {
        let ids = anchors.get(target);
        if (!ids) {
          const targetHtml = target === file ? html : await readFile(target, "utf8");
          ids = new Set(
            [...targetHtml.matchAll(/\b(?:id|name)\s*=\s*["']([^"']+)["']/gi)].map(
              (item) => item[1] ?? "",
            ),
          );
          anchors.set(target, ids);
        }
        let fragment: string;
        try {
          fragment = decodeURIComponent(url.hash.slice(1));
        } catch {
          errors.push(`${documentPath}: invalid fragment`);
          continue;
        }
        if (!ids.has(fragment))
          errors.push(`${documentPath}: missing fragment ${url.hash} in ${url.pathname}`);
      }
    }
  }
  if (errors.length)
    throw new Error(
      `link check: ${errors.length} broken local links or assets\n${errors.slice(0, 10).join("\n")}`,
    );
}
