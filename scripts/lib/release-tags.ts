import { spawnSync } from "node:child_process";
import { toolingSkillsFolder } from "./tooling-skills.ts";
import { compareVersions, parseVersion } from "./version.ts";

/** The released versions of a skill, newest first. */
export function readReleasedVersions(root: string, skill: string): string[] {
  const prefix = `refs/tags/${skill}/v`;
  return git(root, "for-each-ref", "--format=%(refname)", `refs/tags/${skill}/`)
    .split("\n")
    .filter((ref) => ref.startsWith(prefix))
    .flatMap((ref) => {
      const text = ref.slice(prefix.length);
      const version = parseVersion(text);
      return version === undefined ? [] : [{ text, version }];
    })
    .sort((a, b) => compareVersions(b.version, a.version))
    .map(({ text }) => text);
}

/** The files in the skill's folder that differ from a release, whether or not they are committed. */
export function readChangedFiles(root: string, skill: string, version: string): string[] {
  const folder = `${toolingSkillsFolder}/${skill}`;
  const tag = `refs/tags/${skill}/v${version}`;
  const changed = git(root, "diff", "--name-only", "--no-renames", "-z", tag, "--", folder);
  const untracked = git(root, "ls-files", "--others", "--exclude-standard", "-z", "--", folder);
  const files = (changed + untracked).split("\0").filter((file) => file !== "");
  return [...new Set(files)].map((file) => file.slice(folder.length + 1)).sort();
}

export function readReleasedSkillFile(root: string, skill: string, version: string): string {
  return git(root, "show", `refs/tags/${skill}/v${version}:${toolingSkillsFolder}/${skill}/SKILL.md`);
}

function git(root: string, ...args: string[]): string {
  const { status, stdout, stderr, error } = spawnSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: Infinity });
  if (status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${stderr || error}`);
  }
  return stdout;
}
