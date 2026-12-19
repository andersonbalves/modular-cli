/** Include checked code examples in the text export, preserving other MDX components as source. */
export async function expandExamples(
  content: string,
  readExample: (file: string) => Promise<string>,
): Promise<string> {
  const pattern =
    /<ExampleCode\s+file="((?:(?:sdk|fp)\/[a-z][a-z0-9-]*\.ts|[a-z][a-z0-9-]*\.tsx))"\s*\/>/g;
  const matches = [...content.matchAll(pattern)];
  const replacements = await Promise.all(
    matches.map(async (match) => {
      const file = match[1]!;
      const code = await readExample(file);
      const fence = "`".repeat(
        Math.max(3, ...[...code.matchAll(/`+/g)].map((run) => run[0].length + 1)),
      );
      return `${fence}${file.endsWith(".tsx") ? "tsx" : "ts"}\n${code.trimEnd()}\n${fence}`;
    }),
  );
  let index = 0;
  return content.replace(pattern, () => replacements[index++]!);
}

/** Keep root-relative documentation links usable when the site is hosted below a base path. */
export function prefixDocLinks(content: string, basePath: string): string {
  return basePath ? content.replace(/\]\(\/docs(?=\/|\))/g, `](${basePath}/docs`) : content;
}
