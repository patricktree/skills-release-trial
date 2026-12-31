import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { toolingSkillsFolder, type Frontmatter } from "./tooling-skills.ts";

/** A release's own name for a skill's archive, with its content. */
export type Archive = { file: string; skill: Frontmatter; bytes: Buffer };

export function releaseTag({ name, version }: Frontmatter): string {
  return `${name}/v${version}`;
}

/**
 * Packs a skill's folder as of the last commit, with `SKILL.md` at the root of the archive. The same
 * content always gives the same archive, so the time is fixed.
 */
export function packSkill(root: string, folder: string, skill: Frontmatter): Archive {
  const tar = execFileSync(
    "git",
    ["archive", "--format=tar", "--mtime=1970-01-01T00:00:00Z", `HEAD:${toolingSkillsFolder}/${folder}`],
    { cwd: root, maxBuffer: Infinity },
  );
  return { file: `${skill.name}.tar.gz`, skill, bytes: gzipSync(tar) };
}

/**
 * The index of the discovery draft 0.2.0 (https://github.com/cloudflare/agent-skills-discovery-rfc).
 * Its links are absolute, because it is also served from other addresses. They lead to the archives
 * of the same release, so that every release stays complete on its own.
 */
export function discoveryIndex(repositoryUrl: string, tag: string, archives: Archive[]): string {
  // The slash in the tag would otherwise look like another level of the path.
  const downloads = `${repositoryUrl}/releases/download/${encodeURIComponent(tag)}`;
  const content = {
    $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
    skills: archives.map(({ file, skill, bytes }) => ({
      name: skill.name,
      type: "archive",
      description: skill.description,
      url: `${downloads}/${file}`,
      digest: `sha256:${createHash("sha256").update(bytes).digest("hex")}`,
    })),
  };
  return `${JSON.stringify(content, null, 2)}\n`;
}
