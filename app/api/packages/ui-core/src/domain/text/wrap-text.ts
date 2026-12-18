const TAB = "  ";

const chunks = (word: readonly string[], width: number): string[] => {
  const pieces: string[] = [];
  for (let start = 0; start < word.length; start += width) {
    pieces.push(word.slice(start, start + width).join(""));
  }
  return pieces;
};

const widthOf = (width: number): number =>
  Number.isFinite(width) ? Math.max(1, Math.floor(width)) : 1;

const wrapParagraph = (paragraph: string, width: number): string[] => {
  const lines: string[] = [];
  let line = "";
  let lineLength = 0;
  for (const word of paragraph.split(/ +/u).filter((piece) => piece !== "")) {
    const letters = [...word];
    if (lineLength > 0 && lineLength + 1 + letters.length <= width) {
      line = `${line} ${word}`;
      lineLength += 1 + letters.length;
      continue;
    }
    if (lineLength > 0) lines.push(line);
    if (letters.length <= width) {
      line = word;
      lineLength = letters.length;
      continue;
    }
    const pieces = chunks(letters, width);
    lines.push(...pieces.slice(0, -1));
    line = pieces.at(-1) ?? "";
    lineLength = [...line].length;
  }
  lines.push(line);
  return lines;
};

/**
 * Prose wrapped at spaces into lines of at most `width` code points. Newlines are kept, runs of spaces
 * collapse, tabs count as two spaces and a word longer than the width is broken (REQ-PRES-04).
 */
export const wrapText = (text: string, width: number): string[] =>
  text
    .replaceAll("\t", TAB)
    .split("\n")
    .flatMap((paragraph) => wrapParagraph(paragraph, widthOf(width)));

/** Text cut every `width` code points with spaces kept, for content whose layout matters (code). */
export const hardWrap = (text: string, width: number): string[] =>
  text
    .replaceAll("\t", TAB)
    .split("\n")
    .flatMap((line) => {
      const letters = [...line];
      return letters.length === 0 ? [""] : chunks(letters, widthOf(width));
    });
