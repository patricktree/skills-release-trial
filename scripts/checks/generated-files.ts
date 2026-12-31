import fs from "node:fs";
import path from "node:path";
import { generateFiles } from "../lib/generated-files.ts";
import type { Problem } from "../lib/problem.ts";
import type { ToolingSkill } from "../lib/tooling-skills.ts";

/** Running `generate` would change nothing. */
export function checkGeneratedFiles(root: string, skills: ToolingSkill[]): Problem[] {
  const { files, problems } = generateFiles(root, skills);
  const outdated = files.filter(({ file, text }) => {
    const target = path.join(root, file);
    return !fs.existsSync(target) || fs.readFileSync(target, "utf8") !== text;
  });
  return [
    ...problems,
    ...outdated.map(({ subject, content }) => ({
      subject,
      reason: `${content} missing or out of date; run \`pnpm generate\``,
    })),
  ];
}
