import assert from "node:assert/strict";
import { test } from "node:test";
import { createRepository, skillFile, type TemporaryRepository } from "./temporary-repository.ts";
import { assertUnusableSkillsReported, unusableSkills } from "./unusable-skills.ts";
import type { TestContext } from "node:test";

const file = "skills/tooling/tooling-guidelines-example/SKILL.md";

function createGeneratedRepository(t: TestContext): TemporaryRepository {
  const repository = createRepository(t, {
    "templates/shared-steps.md": "Steps for {{skill}}.\n",
    [file]: skillFile(),
  });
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
