import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { readChangelog, type ChangelogEntry } from "./changelog.ts";
import type { Problem } from "./problem.ts";

export const toolingSkillsFolder = "skills/tooling";

export type ToolingSkill = {
  /** Name of the skill's folder, which identifies the skill in problems. */
  folder: string;
  /** Path of `SKILL.md`, relative to the root of the repository. */
  file: string;
  text: string;
  /** The fields that could be read, for checks that need only one of them. */
  fields: Partial<Frontmatter>;
  /** Missing if it cannot be used; the reason is among the problems. */
  frontmatter: Frontmatter | undefined;
  /** The entries of `CHANGELOG.md`, newest first. Missing if there is no such file. */
  changelog: ChangelogEntry[] | undefined;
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
    const { fields, reasons } = readFrontmatter(text);
    problems.push(...reasons.map((reason) => ({ subject: folder, reason })));
    skills.push({
      folder,
      file,
      text,
      fields,
      frontmatter: isComplete(fields) ? fields : undefined,
      changelog: readChangelogFile(path.join(root, toolingSkillsFolder, folder, "CHANGELOG.md")),
    });
  }
  return { skills, problems };
}

function readChangelogFile(file: string): ChangelogEntry[] | undefined {
  return fs.existsSync(file) ? readChangelog(fs.readFileSync(file, "utf8")) : undefined;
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

function isComplete(fields: Partial<Frontmatter>): fields is Frontmatter {
  return fields.name !== undefined && fields.description !== undefined && fields.version !== undefined;
}

/** Reads only what `generate` needs from the frontmatter. */
function readFrontmatter(text: string): { fields: Partial<Frontmatter>; reasons: string[] } {
  const yaml = /^---\r?\n(.*?)\r?\n---\r?\n/s.exec(text)?.[1];
  if (yaml === undefined) {
    return { fields: {}, reasons: ["SKILL.md does not start with a frontmatter"] };
  }

  let parsed;
  try {
    parsed = parse(yaml);
  } catch (error) {
    const [summary] = String(error).split("\n");
    return { fields: {}, reasons: [`the frontmatter cannot be parsed: ${summary}`] };
  }

  const fields: Partial<Frontmatter> = {};
  const reasons: string[] = [];
  const values = { name: parsed?.name, description: parsed?.description, version: parsed?.metadata?.version };
  for (const field of ["name", "description", "version"] as const) {
    const value: unknown = values[field];
    if (typeof value === "string" && value !== "") {
      fields[field] = value;
    } else {
      const label = field === "version" ? "metadata.version" : field;
      reasons.push(`\`${label}\` in the frontmatter is missing or not a string`);
    }
  }
  return { fields, reasons };
}
