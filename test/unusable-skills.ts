import assert from "node:assert/strict";
import { skillFile } from "./temporary-repository.ts";

const start = "<!-- generated-steps:start -->\n";
const end = "<!-- generated-steps:end -->\n";

/** One usable skill, and one for each reason why `generate` cannot write its files. */
export const unusableSkills = {
  "templates/shared-steps.md": "Steps for {{skill}}.\n",
  "skills/tooling/usable/SKILL.md": skillFile({ name: "usable" }),
  "skills/tooling/no-skill-file/CHANGELOG.md": "# Changelog\n",
  "skills/tooling/no-frontmatter/SKILL.md": "# No frontmatter\n",
  "skills/tooling/invalid-yaml/SKILL.md": skillFile().replace("description: ", 'description: "'),
  "skills/tooling/no-version/SKILL.md": skillFile().replace("  version:", "  revision:"),
  "skills/tooling/no-end-marker/SKILL.md": skillFile().replace(end, ""),
  "skills/tooling/swapped-markers/SKILL.md": skillFile().replace(start + end, end + start),
  "skills/tooling/repeated-markers/SKILL.md": skillFile().replace(start + end, (start + end).repeat(2)),
};

export function assertUnusableSkillsReported(output: string): void {
  assert.match(output, /^no-skill-file: .*SKILL\.md/m);
  assert.match(output, /^no-frontmatter: .*frontmatter/m);
  assert.match(output, /^invalid-yaml: .*frontmatter/m);
  assert.match(output, /^no-version: .*metadata\.version/m);
  for (const skill of ["no-end-marker", "swapped-markers", "repeated-markers"]) {
    assert.match(output, new RegExp(`^${skill}: .*generated-steps`, "m"));
  }
}
