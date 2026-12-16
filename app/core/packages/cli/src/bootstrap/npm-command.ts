import { posix, win32 } from "node:path";

export function npmCommandFor(
  node: string,
  platform: string,
  development: boolean,
): { readonly node: string; readonly cli: string } | undefined {
  if (development) return undefined;
  const path = platform === "win32" ? win32 : posix;
  const root = path.dirname(node);
  const cli =
    platform === "win32"
      ? path.join(root, "node_modules", "npm", "bin", "npm-cli.js")
      : path.join(root, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js");
  return { node, cli };
}
