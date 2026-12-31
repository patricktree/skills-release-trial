import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import type { Problem } from "./problem.ts";

export const toolingSkillsFolder = "skills/tooling";

export type ToolingSkill = {
  /** Name of the skill's folder, which identifies the skill in problems. */
  folder: string;
  /** Path of `SKILL.md`, relative to the root of the repository. */
  file: string;
  text: string;
  /** Missing if it cannot be used; the reason is among the problems. */
  frontmatter: Frontmatter | undefined;
};

export type Frontmatter = { name: string; description: string; version: string };

export function readToolingSkills(root: string): { skills: ToolingSkill[]; problems: Problem[] } {
  const skills: ToolingSkill[] = [];
  const problems: Problem[] = [];
  for (const folder of folders(path.join(root, toolingSkillsFolder))) {
    const file = `${toolingSkillsFolder}/${folder}/SKILL.md`;
    if (!fs.existsSync(path.join(root, file))) {
      problems.push({ subject: folder, reason: `${file} does not exist` });
      continue;
    }
    const text = fs.readFileSync(path.join(root, file), "utf8");
    const { frontmatter, reasons } = readFrontmatter(text);
    problems.push(...reasons.map((reason) => ({ subject: folder, reason })));
    skills.push({ folder, file, text, frontmatter });
  }
  return { skills, problems };
}

function folders(parent: string): string[] {
  if (!fs.existsSync(parent)) {
    return [];
  }
  return fs
    .readdirSync(parent, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

/** Reads only what `generate` needs from the frontmatter. */
function readFrontmatter(text: string): { frontmatter: Frontmatter | undefined; reasons: string[] } {
  const yaml = /^---\r?\n(.*?)\r?\n---\r?\n/s.exec(text)?.[1];
  if (yaml === undefined) {
    return { frontmatter: undefined, reasons: ["SKILL.md does not start with a frontmatter"] };
  }

  let parsed;
  try {
    parsed = parse(yaml);
  } catch (error) {
    const [summary] = String(error).split("\n");
    return { frontmatter: undefined, reasons: [`the frontmatter cannot be parsed: ${summary}`] };
  }

  const name = parsed?.name;
  const description = parsed?.description;
  const version = parsed?.metadata?.version;
  const reasons = Object.entries({ name, description, "metadata.version": version })
    .filter(([, value]) => typeof value !== "string" || value === "")
    .map(([field]) => `\`${field}\` in the frontmatter is missing or not a string`);
  return { frontmatter: reasons.length === 0 ? { name, description, version } : undefined, reasons };
}
