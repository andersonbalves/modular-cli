import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ServerCodeBlock } from "fumadocs-ui/components/codeblock.rsc";

/** A guide example, read at build time from `examples/components`, where `tsc` checks it (REQ-GUIDE-02). */
export async function ExampleCode({ file }: { file: string }) {
  if (!/^[a-z][a-z0-9-]*\.tsx$/.test(file)) throw new Error(`Exemplo inválido: ${file}`);
  const path = join(process.cwd(), "examples/components", file);
  const code = await readFile(path, "utf8").catch((cause: unknown) => {
    throw new Error(`Exemplo ausente: examples/components/${file}`, { cause });
  });
  return <ServerCodeBlock code={code.trimEnd()} lang="tsx" />;
}
