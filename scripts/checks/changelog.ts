import { groupTitles, readChangeGroups } from "../lib/change-groups.ts";
import { guidelineId } from "../lib/guidelines.ts";
import type { Problem } from "../lib/problem.ts";
import type { ToolingSkill } from "../lib/tooling-skills.ts";

const kinds = ["added", "changed", "removed", "renamed", "split", "merged"];
const startsWithId = new RegExp(`^[-*+]\\s+(?:\\*\\*)?\`(${guidelineId})\``);
const startsWithIdAndKind = new RegExp(`^[-*+]\\s+\\*\\*\`${guidelineId}\`: (?:${kinds.join("|")})\\.\\*\\*`);

/** The changelog can be read, and major changes that start with an ID use one of the six kinds. */
export function checkChangelog(skills: ToolingSkill[]): Problem[] {
  return skills.flatMap(({ folder, changelog }) => {
    if (changelog === undefined) {
      return [{ subject: folder, reason: "CHANGELOG.md does not exist" }];
    }
    if (changelog.length === 0) {
      return [{ subject: folder, reason: "CHANGELOG.md has no entry for a version" }];
    }
    return changelog
      .flatMap(({ version, text }) => findReasons(version, text))
      .map((reason) => ({ subject: folder, reason }));
  });
}

function findReasons(version: string, text: string): string[] {
  const { major, minor, patch } = groupTitles;
  return readChangeGroups(text).flatMap(({ heading, step, changes }) => {
    if (step === undefined) {
      return [`"${heading}" in the changelog entry for ${version} is not "${major}", "${minor}" or "${patch}"`];
    }
    if (step !== "major") {
      return [];
    }
    return changes
      .filter((change) => !startsWithIdAndKind.test(change))
      .flatMap((change) => startsWithId.exec(change)?.[1] ?? [])
      .map(
        (id) =>
          `the major change of \`${id}\` in ${version} does not start with "**\`${id}\`: <kind>.**", where the kind is ${kinds.slice(0, -1).join(", ")} or ${kinds.at(-1)}`,
      );
  });
}
