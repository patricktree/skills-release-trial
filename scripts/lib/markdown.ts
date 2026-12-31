export type Section = {
  level: number;
  /** The whole line, with the `#` characters. */
  heading: string;
  title: string;
  /** The lines up to the next heading of any level, without fenced code blocks. */
  lines: string[];
};

/** Splits a Markdown text at its headings. What looks like a heading in a fenced code block is not one. */
export function readSections(text: string): Section[] {
  const sections: Section[] = [];
  let fence: string | undefined;
  for (const line of text.split(/\r?\n/)) {
    if (fence !== undefined) {
      const closing = /^\s*(`{3,}|~{3,})\s*$/.exec(line)?.[1];
      if (closing?.startsWith(fence)) {
        fence = undefined;
      }
      continue;
    }
    fence = /^\s*(`{3,}(?=[^`]*$)|~{3,})/.exec(line)?.[1];
    if (fence !== undefined) {
      continue;
    }
    const [, marks, title] = /^ {0,3}(#{1,6})(?:\s+(.*))?$/.exec(line) ?? [];
    if (marks === undefined) {
      sections.at(-1)?.lines.push(line);
    } else {
      sections.push({ level: marks.length, heading: line.trim(), title: title?.trim() ?? "", lines: [] });
    }
  }
  return sections;
}
