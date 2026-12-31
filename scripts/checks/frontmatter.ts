import type { Problem } from "../lib/problem.ts";
import type { ToolingSkill } from "../lib/tooling-skills.ts";
import { parseVersion } from "../lib/version.ts";

const maximumDescriptionLength = 1024;

/** `name`, `description` and `metadata.version` are valid. Reading the skills already reported missing ones. */
export function checkFrontmatter(skills: ToolingSkill[]): Problem[] {
  return skills.flatMap(({ folder, fields: { name, description, version } }) => {
    const reasons: string[] = [];
    if (name !== undefined && name !== folder) {
      reasons.push(`\`name\` in the frontmatter is \`${name}\`, not the name of the folder`);
    }
    const length = [...(description ?? "")].length;
    if (length > maximumDescriptionLength) {
      reasons.push(
        `\`description\` in the frontmatter has ${length} characters; at most ${maximumDescriptionLength} are allowed`,
      );
    }
    if (version !== undefined && parseVersion(version) === undefined) {
      reasons.push(`\`metadata.version\` in the frontmatter is \`${version}\`, not a version such as 1.2.3`);
    }
    return reasons.map((reason) => ({ subject: folder, reason }));
  });
}
