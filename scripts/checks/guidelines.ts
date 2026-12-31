import { readGuidelines } from "../lib/guidelines.ts";
import type { Problem } from "../lib/problem.ts";
import type { ToolingSkill } from "../lib/tooling-skills.ts";

/** Headings have the agreed form, IDs are unique, and each guideline has a "Do". */
export function checkGuidelines(skills: ToolingSkill[]): Problem[] {
  return skills.flatMap(({ folder, text }) => findReasons(text).map((reason) => ({ subject: folder, reason })));
}

function findReasons(text: string): string[] {
  const read = readGuidelines(text);
  if (read === undefined) {
    return ['SKILL.md has no section "## Guidelines"'];
  }
  const { guidelines, malformed } = read;
  const ids = guidelines.map(({ id }) => id);
  const repeatedIds = new Set(ids.filter((id, index) => ids.indexOf(id) !== index));
  return [
    ...malformed.map(({ heading }) => `the heading "${heading}" does not have the form "### \`<id>\`: <Title>"`),
    ...[...repeatedIds].map((id) => `the guideline ID \`${id}\` is used more than once`),
    ...guidelines
      .filter(({ lines }) => !lines.some((line) => line.startsWith("**Do:**")))
      .map(({ id }) => `the guideline \`${id}\` has no "**Do:**"`),
  ];
}
