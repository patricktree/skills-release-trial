import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { reportProblems, type Problem } from "./lib/problem.ts";
import { toolingSkillsFolder } from "./lib/tooling-skills.ts";

// Installs the skills from the checkout into an empty folder, with the skills CLI pinned in
// package.json, and checks that exactly the expected skills and files arrive.

const skillFiles = ["CHANGELOG.md", "SKILL.md"];

const source = path.join(process.cwd(), toolingSkillsFolder);
const expectedSkills = readFolders(source);
// The CLI fails if it finds no skill, but having none yet is fine.
if (expectedSkills.length > 0) {
  const temporaryFolder = fs.mkdtempSync(path.join(os.tmpdir(), "tooling-skills-installation-"));
  try {
    reportProblems(compare(install(temporaryFolder)));
  } finally {
    fs.rmSync(temporaryFolder, { recursive: true, force: true });
  }
}

/** Returns the folder with the installed skills. */
function install(temporaryFolder: string): string {
  const home = path.join(temporaryFolder, "home");
  const project = path.join(temporaryFolder, "project");
  fs.mkdirSync(home);
  fs.mkdirSync(project);
  const cli = path.join(import.meta.dirname, "../node_modules/.bin/skills");
  const { status, stdout, stderr, error } = spawnSync(
    cli,
    ["add", source, "--skill", "*", "--agent", "universal", "--yes"],
    // An empty home folder keeps the settings and global skills of this machine out.
    { cwd: project, encoding: "utf8", env: { ...process.env, HOME: home, CI: "1", DISABLE_TELEMETRY: "1" } },
  );
  if (status !== 0) {
    reportProblems([{ subject: "skills CLI", reason: `installation failed\n${error ?? stdout + stderr}` }]);
  }
  return path.join(project, ".agents/skills");
}

function compare(installed: string): Problem[] {
  const installedSkills = readFolders(installed);
  return [
    ...expectedSkills
      .filter((skill) => !installedSkills.includes(skill))
      .map((skill) => ({ subject: skill, reason: "the skills CLI does not install this skill" })),
    ...installedSkills
      .filter((skill) => !expectedSkills.includes(skill))
      .map((skill) => ({ subject: skill, reason: "the skills CLI installs this unexpected skill" })),
    ...expectedSkills
      .filter((skill) => installedSkills.includes(skill))
      .flatMap((skill) =>
        compareFiles(path.join(source, skill), path.join(installed, skill)).map((reason) => ({ subject: skill, reason })),
      ),
  ];
}

function compareFiles(source: string, installed: string): string[] {
  const sourceFiles = readFiles(source);
  const installedFiles = readFiles(installed);
  const expectedFiles = [...new Set([...skillFiles, ...sourceFiles])];
  return [
    ...expectedFiles
      .filter((file) => !installedFiles.includes(file))
      .map((file) => `the skills CLI does not install ${file}`),
    ...installedFiles
      .filter((file) => !skillFiles.includes(file))
      .map((file) => `the skills CLI installs the unexpected file ${file}`),
    ...installedFiles
      .filter((file) => sourceFiles.includes(file))
      .filter((file) => !fs.readFileSync(path.join(source, file)).equals(fs.readFileSync(path.join(installed, file))))
      .map((file) => `the skills CLI changes ${file}`),
  ];
}

function readFolders(parent: string): string[] {
  return fs.existsSync(parent)
    ? fs
        .readdirSync(parent, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
    : [];
}

function readFiles(folder: string): string[] {
  return fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)))
    .sort();
}
