/** The guide example files that `tsc` reported errors for, by file name, sorted (REQ-GUIDE-02). */
export function exampleTypeErrors(output: string): string[] {
  const files = new Set<string>();
  for (const match of output.matchAll(
    /(?:^|\s|examples\/)(components|sdk|fp)\/([\w-]+\.tsx?)\(\d+,\d+\): error /gm,
  ))
    files.add(match[1] === "components" ? match[2]! : `${match[1]}/${match[2]}`);
  return [...files].sort();
}
