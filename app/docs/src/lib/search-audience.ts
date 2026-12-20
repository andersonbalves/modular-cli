/** Shared reference is relevant to each audience; guides belong to their primary journey. */
export function audienceTags(url: string): string | string[] {
  if (url.startsWith("/docs/addons")) return "addons";
  if (url.startsWith("/docs/arquitetura")) return "core";
  if (url.startsWith("/docs/referencia")) return ["cli", "addons", "core"];
  return "cli";
}
