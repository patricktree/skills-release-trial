import { checkGeneratedFiles } from "./checks/generated-files.ts";
import { checkChangelog } from "./checks/changelog.ts";
import { checkFrontmatter } from "./checks/frontmatter.ts";
import { checkGuidelines } from "./checks/guidelines.ts";
import { checkReleases } from "./checks/releases.ts";
import { reportProblems } from "./lib/problem.ts";
import { readToolingSkills } from "./lib/tooling-skills.ts";

const root = process.cwd();
const { skills, problems } = readToolingSkills(root);

// Each area of rules has its own module in `checks/`.
reportProblems([
  ...problems,
  ...checkGeneratedFiles(root, skills),
  ...checkFrontmatter(skills),
  ...checkGuidelines(skills),
  ...checkChangelog(skills),
  ...checkReleases(root, skills),
]);
