import { readSections, type Section } from "./markdown.ts";

export type Guideline = { id: string; lines: string[] };

/** A guideline ID, as the source of a regular expression. */
export const guidelineId = "[a-z0-9]+(?:-[a-z0-9]+)*";

const guidelineHeading = new RegExp(`^### \`(${guidelineId})\`: \\S`);

/**
 * Reads the guidelines from the text of a `SKILL.md`. They are everything after "## Guidelines", so each
 * heading there has to belong to a guideline.
 */
export function readGuidelines(text: string): { guidelines: Guideline[]; malformed: Section[] } | undefined {
  const sections = readSections(text);
  const start = sections.findIndex(({ level, title }) => level === 2 && title === "Guidelines");
  if (start === -1) {
    return undefined;
  }
  const guidelines: Guideline[] = [];
  const malformed: Section[] = [];
  for (const section of sections.slice(start + 1)) {
    const id = guidelineHeading.exec(section.heading)?.[1];
    if (id === undefined) {
      malformed.push(section);
    } else {
      guidelines.push({ id, lines: section.lines });
    }
  }
  return { guidelines, malformed };
}
