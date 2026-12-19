import { err, ok, type Result } from "neverthrow";

export type GifSize = Readonly<{ width: number; height: number }>;

/** The Showcase component name as a file name; shared by generation and the build check. */
export const gifFileName = (component: string): string =>
  `${component.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()}.gif`;

/** The logical screen size, read from the 10-byte GIF header. */
export function readGifSize(bytes: Uint8Array): Result<GifSize, string> {
  const signature = Buffer.from(bytes.subarray(0, 6)).toString("latin1");
  if (bytes.length < 10 || !/^GIF8[79]a$/.test(signature)) return err("not a GIF");
  return ok({
    width: bytes[6]! | (bytes[7]! << 8),
    height: bytes[8]! | (bytes[9]! << 8),
  });
}

/** Every GIF shares the first one's size, and that size is landscape (REQ-GIF-03). */
export function checkUniformLandscape(sizes: ReadonlyMap<string, GifSize>): Result<void, string> {
  const entries = [...sizes];
  const first = entries[0]?.[1];
  if (!first) return ok(undefined);
  if (first.width <= first.height)
    return err(`size ${first.width}x${first.height} is not landscape`);
  const different = entries
    .filter(([, size]) => size.width !== first.width || size.height !== first.height)
    .map(([name]) => name);
  return different.length === 0
    ? ok(undefined)
    : err(`not the size ${first.width}x${first.height} of the others: ${different.join(", ")}`);
}
