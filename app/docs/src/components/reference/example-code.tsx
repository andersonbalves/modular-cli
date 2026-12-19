import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ServerCodeBlock } from "fumadocs-ui/components/codeblock.rsc";

/** A guide example, read at build time from `examples/components`, `examples/sdk` or `examples/fp`, where `tsc` checks it (REQ-GUIDE-02). */
export async function ExampleCode({ file }: { file: string }) {
  if (!/^(?:(?:sdk|fp)\/[a-z][a-z0-9-]*\.ts|[a-z][a-z0-9-]*\.tsx)$/.test(file))
    throw new Error(`Exemplo inválido: ${file}`);
  const folder = file.includes("/") ? "examples" : "examples/components";
  const code = await readFile(join(process.cwd(), folder, file), "utf8").catch((cause: unknown) => {
    throw new Error(`Exemplo ausente: ${folder}/${file}`, { cause });
  });
  return <ServerCodeBlock code={code.trimEnd()} lang={file.endsWith(".tsx") ? "tsx" : "ts"} />;
}
