import fs from "node:fs";
import path from "node:path";
import type { Problem } from "./problem.ts";
import { toolingSkillsFolder, type Frontmatter, type ToolingSkill } from "./tooling-skills.ts";

const sharedStepsFile = "templates/shared-steps.md";
const marketplaceFile = ".claude-plugin/marketplace.json";
const startMarker = "<!-- generated-steps:start -->";
const endMarker = "<!-- generated-steps:end -->";

export type GeneratedFile = {
  /** The tooling skill or file that a problem with this file belongs to. */
  subject: string;
  /** What is generated in this file, with its verb, for messages. */
  content: string;
  /** Path relative to the root of the repository. */
  file: string;
  /** The complete text of the file. */
  text: string;
};

/**
 * Works out all generated files without writing them. Files that depend on a skill with an unusable
 * frontmatter are left out, because reading that skill already reported the problem.
 */
export function generateFiles(root: string, skills: ToolingSkill[]): { files: GeneratedFile[]; problems: Problem[] } {
  const steps = fs.readFileSync(path.join(root, sharedStepsFile), "utf8").trim();
  const files: GeneratedFile[] = [];
  const problems: Problem[] = [];

  for (const { folder, file, text, frontmatter } of skills) {
    if (frontmatter === undefined) {
      continue;
    }
    const newText = replaceBetweenMarkers(text, steps.replaceAll("{{skill}}", () => frontmatter.name));
    if (newText === undefined) {
      problems.push({
        subject: folder,
        reason: `SKILL.md needs exactly one ${startMarker} and, after it, exactly one ${endMarker}`,
      });
    } else {
      files.push({ subject: folder, content: `the steps from ${sharedStepsFile} are`, file, text: newText });
    }
  }

  const entries = skills.flatMap(({ folder, frontmatter }) => (frontmatter ? [marketplaceEntry(folder, frontmatter)] : []));
  if (entries.length === skills.length) {
    files.push({ subject: marketplaceFile, content: "the file is", file: marketplaceFile, text: marketplace(entries) });
  }

  return { files, problems };
}

function replaceBetweenMarkers(text: string, replacement: string): string | undefined {
  const [before, afterStart, ...moreStarts] = text.split(startMarker);
  const [, after, ...moreEnds] = afterStart?.split(endMarker) ?? [];
  if (before === undefined || after === undefined || moreStarts.length > 0 || moreEnds.length > 0 || before.includes(endMarker)) {
    return undefined;
  }
  return `${before}${startMarker}\n\n${replacement}\n\n${endMarker}${after}`;
}

function marketplace(entries: object[]): string {
  const content = {
    name: "patricktree",
    description: "Agent skills with opinionated defaults for setting up and maintaining TypeScript projects",
    owner: { name: "patricktree" },
    plugins: entries,
  };
  return `${JSON.stringify(content, null, 2)}\n`;
}

/**
 * All skills share the folder above them as `source`. With the skill's own folder there, or with a
 * `plugin.json`, Codex installs the plugin but does not load the skill.
 */
function marketplaceEntry(folder: string, { name, description, version }: Frontmatter): object {
  return {
    name,
    description,
    version,
    source: `./${toolingSkillsFolder}`,
    strict: false,
    skills: [`./${folder}`],
  };
}
