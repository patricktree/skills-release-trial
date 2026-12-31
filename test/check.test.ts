import assert from "node:assert/strict";
import { test } from "node:test";
import { createRepository, repositoryFiles, skillFile, type TemporaryRepository } from "./temporary-repository.ts";
import { assertUnusableSkillsReported, unusableSkills } from "./unusable-skills.ts";
import type { TestContext } from "node:test";

const file = "skills/tooling/tooling-guidelines-example/SKILL.md";

function createGeneratedRepository(t: TestContext): TemporaryRepository {
  const repository = createRepository(t, repositoryFiles());
  repository.run("generate");
  repository.commit();
  return repository;
}

test("check passes when the generated files are up to date", (t) => {
  const repository = createGeneratedRepository(t);

  const result = repository.run("check");

  assert.equal(result.exitCode, 0, result.output);
});

test("check reports edited shared steps and an outdated marketplace together, and changes nothing", (t) => {
  const repository = createGeneratedRepository(t);
  repository.write(
    file,
    repository.read(file).replace("Steps for", "My steps for").replace("Example guidelines", "New description"),
  );
  repository.commit();

  const result = repository.run("check");

  assert.equal(result.exitCode, 1);
  assert.match(result.output, /tooling-guidelines-example: .*shared-steps\.md/);
  assert.match(result.output, /marketplace\.json: .*out of date/);
  assert.deepEqual(repository.changedFiles(), []);
});

test("check reports a changed source of the shared steps", (t) => {
  const repository = createGeneratedRepository(t);
  repository.write("templates/shared-steps.md", "Better steps for {{skill}}.\n");

  const result = repository.run("check");

  assert.equal(result.exitCode, 1);
  assert.match(result.output, /tooling-guidelines-example: .*shared-steps\.md/);
  assert.doesNotMatch(result.output, /marketplace\.json/);
});

test("check passes without tooling skills", (t) => {
  const repository = createRepository(t, { "templates/shared-steps.md": "Steps for {{skill}}.\n" });
  repository.run("generate");

  const result = repository.run("check");

  assert.equal(result.exitCode, 0, result.output);
});

test("check reports everything that keeps generate from working, for all skills", (t) => {
  const repository = createRepository(t, unusableSkills);

  const result = repository.run("check");

  assert.equal(result.exitCode, 1);
  assertUnusableSkillsReported(result.output);
});

test("check reports the problems of all skills and areas in one run", (t) => {
  const repository = createRepository(t, {
    "templates/shared-steps.md": "Steps for {{skill}}.\n",
    "skills/tooling/first/SKILL.md": skillFile({ name: "wrong", version: "1.2.0", guidelines: "### `a`: A\n\nNo advice.\n" }),
    "skills/tooling/first/CHANGELOG.md": "# Changelog\n\n## 1.0.0\n\n### Major Changes\n\n- **`a`: new.** Why.\n",
    "skills/tooling/second/SKILL.md": skillFile({ name: "second" }),
    "skills/tooling/second/CHANGELOG.md": "# Changelog\n\n## 1.0.0\n\nFirst version.\n",
  });
  repository.git("tag", "second/v1.0.0");
  repository.write("skills/tooling/second/CHANGELOG.md", "# Changelog\n\n## 1.0.0\n\nThe first version.\n");

  const { exitCode, output } = repository.run("check");

  assert.equal(exitCode, 1);
  for (const problem of [
    /^first: .*shared-steps\.md/m,
    /^second: .*shared-steps\.md/m,
    /^\.claude-plugin\/marketplace\.json: /m,
    /^first: `name` .*`wrong`/m,
    /^first: the guideline `a` has no "\*\*Do:\*\*"/m,
    /^first: the major change of `a`/m,
    /^first: version 1\.2\.0 .*must be 1\.0\.0/m,
    /^first: the newest entry in CHANGELOG\.md is for 1\.0\.0/m,
    /^second: differs from its release tag second\/v1\.0\.0 \(CHANGELOG\.md\)/m,
  ]) {
    assert.match(output, problem);
  }
});
