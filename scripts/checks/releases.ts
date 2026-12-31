import { groupTitles, readChangeGroups, steps, type ChangeGroup } from "../lib/change-groups.ts";
import { readGuidelines } from "../lib/guidelines.ts";
import type { Problem } from "../lib/problem.ts";
import { readChangedFiles, readReleasedSkillFile, readReleasedVersions } from "../lib/release-tags.ts";
import type { ToolingSkill } from "../lib/tooling-skills.ts";
import { nextVersions, parseVersion, type Step } from "../lib/version.ts";

/**
 * Compares each skill with its own release tags. A released version is identical to its tag. Any other
 * version is the next one, and its changelog entry fits to what changed.
 */
export function checkReleases(root: string, skills: ToolingSkill[]): Problem[] {
  return skills.flatMap((skill) => {
    const { version } = skill.fields;
    if (version === undefined || parseVersion(version) === undefined) {
      return [];
    }
    const released = readReleasedVersions(root, skill.folder);
    const reasons = released.includes(version)
      ? compareWithTag(root, skill.folder, version)
      : checkNewVersion(root, skill, version, released[0]);
    return reasons.map((reason) => ({ subject: skill.folder, reason }));
  });
}

function compareWithTag(root: string, folder: string, version: string): string[] {
  const files = readChangedFiles(root, folder, version);
  return files.length === 0
    ? []
    : [`differs from its release tag ${folder}/v${version} (${files.join(", ")}); a change needs a new version`];
}

function checkNewVersion(root: string, skill: ToolingSkill, version: string, latest: string | undefined): string[] {
  const reasons: string[] = [];
  const next = latest === undefined ? undefined : nextVersions(parseVersion(latest)!);
  const step = steps.find((candidate) => next?.[candidate] === version);
  if (next === undefined && version !== "1.0.0") {
    reasons.push(
      `version ${version} has no release tag before it, so it must be 1.0.0 (if tags are missing here, run \`git fetch --tags\`)`,
    );
  }
  if (next !== undefined && step === undefined) {
    reasons.push(
      `version ${version} is not one step above the latest release ${latest}; use ${next.patch}, ${next.minor} or ${next.major}`,
    );
  }

  const newest = skill.changelog?.[0];
  const isDescribed = newest?.version === version;
  const groups = isDescribed ? readChangeGroups(newest.text) : [];
  if (newest !== undefined && !isDescribed) {
    reasons.push(`the newest entry in CHANGELOG.md is for ${newest.version}, but the version is ${version}`);
  }
  if (step !== undefined && isDescribed) {
    const highest = steps.find((candidate) => groups.some((group) => group.step === candidate && group.changes.length > 0));
    if (highest !== step) {
      const found = highest === undefined ? "missing" : `"${groupTitles[highest]}"`;
      reasons.push(
        `${version} is a ${step} version, but the highest group with changes in its changelog entry is ${found}`,
      );
    }
  }

  if (latest !== undefined) {
    reasons.push(...compareGuidelineIds(readReleasedSkillFile(root, skill.folder, latest), skill.text, { version, latest, step, groups }));
  }
  return reasons;
}

/** A guideline ID appears or disappears only in a major version with an entry that names it. */
function compareGuidelineIds(
  releasedText: string,
  text: string,
  { version, latest, step, groups }: { version: string; latest: string; step: Step | undefined; groups: ChangeGroup[] },
): string[] {
  const before = readGuidelines(releasedText)?.guidelines.map(({ id }) => id);
  const now = readGuidelines(text)?.guidelines.map(({ id }) => id);
  if (before === undefined || now === undefined) {
    return [];
  }
  const majorLines = groups.filter((group) => group.step === "major").flatMap(({ lines }) => lines);
  const isNamed = (id: string) => majorLines.some((line) => line.includes(`\`${id}\``));
  const changes = [
    ...[...new Set(now)].filter((id) => !before.includes(id)).map((id) => ({ id, change: "new" })),
    ...before.filter((id) => !now.includes(id)).map((id) => ({ id, change: "gone" })),
  ];
  return changes.flatMap(({ id, change }) => {
    const reason = `the guideline \`${id}\` is ${change} since ${latest}`;
    if (step !== "major") {
      return [`${reason}, which needs a major version with an entry that names it`];
    }
    return isNamed(id) ? [] : [`${reason}, but no entry under "${groupTitles.major}" of ${version} names it`];
  });
}
