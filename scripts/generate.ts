import fs from "node:fs";
import path from "node:path";
import { generateFiles } from "./lib/generated-files.ts";
import { reportProblems } from "./lib/problem.ts";
import { readToolingSkills } from "./lib/tooling-skills.ts";

const root = process.cwd();
const { skills, problems: readProblems } = readToolingSkills(root);
const { files, problems: generateProblems } = generateFiles(root, skills);
const problems = [...readProblems, ...generateProblems];

reportProblems(problems);
if (problems.length === 0) {
  for (const { file, text } of files) {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  }
}
