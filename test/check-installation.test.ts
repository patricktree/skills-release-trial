import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createRepository, skillFile } from "./temporary-repository.ts";

// Runs the real skills CLI, which needs no network for a local folder.
function checkInstallation(t: TestContext, files: Record<string, string>): { exitCode: number | null; output: string } {
  const repository = createRepository(t, files);
  const result = repository.run("check-installation");
  assert.deepEqual(repository.changedFiles(), []);
  return result;
}

const twoSkills = {
  "skills/tooling/first/SKILL.md": skillFile({ name: "first" }),
  "skills/tooling/first/CHANGELOG.md": "# Changelog\n",
  "skills/tooling/second/SKILL.md": skillFile({ name: "second" }),
  "skills/tooling/second/CHANGELOG.md": "# Changelog\n",
};

test("check-installation passes when all skills arrive complete", (t) => {
  const { exitCode, output } = checkInstallation(t, twoSkills);
  assert.equal(exitCode, 0, output);
});

test("check-installation passes without tooling skills", (t) => {
  const { exitCode, output } = checkInstallation(t, { "templates/shared-steps.md": "Steps.\n" });
  assert.equal(exitCode, 0, output);
});

for (const [problem, files, expected] of [
  [
    "a skill that the CLI does not offer",
    { "skills/tooling/second/SKILL.md": skillFile({ name: "second" }).replace("metadata:", "metadata:\n  internal: true") },
    "second: the skills CLI does not install this skill\n",
  ],
  [
    "a skill that arrives under another name",
    { "skills/tooling/second/SKILL.md": skillFile({ name: "third" }) },
    "second: the skills CLI does not install this skill\nthird: the skills CLI installs this unexpected skill\n",
  ],
  [
    "a file that the CLI leaves out",
    { "skills/tooling/first/metadata.json": "{}\n" },
    "first: the skills CLI does not install metadata.json\n",
  ],
  [
    "a file that does not belong to a skill",
    { "skills/tooling/first/references/more.md": "More.\n" },
    "first: the skills CLI installs the unexpected file references/more.md\n",
  ],
] as const) {
  test(`check-installation reports ${problem}`, (t) => {
    const { exitCode, output } = checkInstallation(t, { ...twoSkills, ...files });
    assert.equal(exitCode, 1);
    assert.equal(output, expected);
  });
}

test("check-installation reports a missing changelog", (t) => {
  const { "skills/tooling/first/CHANGELOG.md": _, ...files } = twoSkills;
  const { exitCode, output } = checkInstallation(t, files);
  assert.equal(exitCode, 1);
  assert.equal(output, "first: the skills CLI does not install CHANGELOG.md\n");
});

test("check-installation reports that the CLI finds no skill at all", (t) => {
  const { exitCode, output } = checkInstallation(t, { "skills/tooling/first/SKILL.md": "# No frontmatter\n" });
  assert.equal(exitCode, 1);
  assert.match(output, /No valid skills found/);
});
