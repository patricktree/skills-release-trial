import fs from "node:fs";
import path from "node:path";
import { readChangelog } from "./lib/changelog.ts";
import { reportProblems } from "./lib/problem.ts";
import { discoveryIndex, packSkill, releaseTag } from "./lib/releases.ts";
import { readToolingSkills, toolingSkillsFolder } from "./lib/tooling-skills.ts";

// Builds the release of every skill's current version, without publishing anything. The release
// workflow relies on this layout: `dist/releases/<tag>/` holds `notes.md`, the text of the release,
// and `assets/`, the files to attach.

const root = process.cwd();
const repositoryUrl = `https://github.com/${process.env.GITHUB_REPOSITORY ?? "patricktree/skills"}`;
const output = path.join(root, "dist/releases");

const { skills, problems } = readToolingSkills(root);
const releases = skills.flatMap(({ folder, frontmatter }) => {
  if (frontmatter === undefined) {
    return [];
  }
  const file = `${toolingSkillsFolder}/${folder}/CHANGELOG.md`;
  const changelog = fs.existsSync(path.join(root, file)) ? fs.readFileSync(path.join(root, file), "utf8") : "";
  const entry = readChangelog(changelog).find(({ version }) => version === frontmatter.version);
  if (!entry?.text) {
    problems.push({ subject: folder, reason: `${file} has no entry with a text for version ${frontmatter.version}` });
    return [];
  }
  return [{ folder, skill: frontmatter, notes: entry.text }];
});

reportProblems(problems);
fs.rmSync(output, { recursive: true, force: true });
if (problems.length === 0) {
  const archives = releases.map(({ folder, skill }) => packSkill(root, folder, skill));
  for (const { skill, notes } of releases) {
    const tag = releaseTag(skill);
    const assets = path.join(output, tag, "assets");
    fs.mkdirSync(assets, { recursive: true });
    fs.writeFileSync(path.join(output, tag, "notes.md"), `${notes}\n`);
    fs.writeFileSync(path.join(assets, "index.json"), discoveryIndex(repositoryUrl, tag, archives));
    for (const { file, bytes } of archives) {
      fs.writeFileSync(path.join(assets, file), bytes);
    }
  }
}
