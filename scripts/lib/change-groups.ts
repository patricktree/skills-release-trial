import { readSections } from "./markdown.ts";
import type { Step } from "./version.ts";

export type ChangeGroup = {
  heading: string;
  /** Missing if the heading is not one of the agreed ones. */
  step: Step | undefined;
  /** The text of the group, without fenced code blocks. */
  lines: string[];
  /** The first line of each change. */
  changes: string[];
};

export const groupTitles: Record<Step, string> = {
  major: "Major Changes",
  minor: "Minor Changes",
  patch: "Patch Changes",
};

export const steps = ["major", "minor", "patch"] as const satisfies Step[];

/** Reads the groups in the text of one changelog entry. */
export function readChangeGroups(text: string): ChangeGroup[] {
  return readSections(text)
    .filter(({ level }) => level === 3)
    .map(({ heading, title, lines }) => ({
      heading,
      step: steps.find((step) => groupTitles[step] === title),
      lines,
      changes: lines.filter((line) => /^[-*+]\s/.test(line)),
    }));
}
