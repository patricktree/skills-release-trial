import assert from "node:assert/strict";
import { test } from "node:test";
import { createRepository, skillFile } from "./temporary-repository.ts";
import { assertUnusableSkillsReported, unusableSkills } from "./unusable-skills.ts";

test("generate writes the shared steps with the skill's name, and nothing outside the markers", (t) => {
  const repository = createRepository(t, {
    "templates/shared-steps.md": "## Steps\n\nRead `.agents/skill-state/{{skill}}.md`. {{skill}} costs $& and $1.\n",
    "skills/tooling/tooling-guidelines-example/SKILL.md": `---
name: tooling-guidelines-example
description: "Example guidelines: one, two."
metadata:
  version: "1.2.3"
---

# {{skill}} stays  

<!-- generated-steps:start -->
old text
<!-- generated-steps:end -->

## Guidelines
no newline at the end`,
  });

  const result = repository.run("generate");

  assert.equal(result.exitCode, 0, result.output);
  assert.equal(
    repository.read("skills/tooling/tooling-guidelines-example/SKILL.md"),
    `---
name: tooling-guidelines-example
description: "Example guidelines: one, two."
metadata:
  version: "1.2.3"
---

# {{skill}} stays  

<!-- generated-steps:start -->

## Steps

Read \`.agents/skill-state/tooling-guidelines-example.md\`. tooling-guidelines-example costs $& and $1.

<!-- generated-steps:end -->

## Guidelines
no newline at the end`,
  );
});

test("generate writes one marketplace entry per skill, and no plugin.json", (t) => {
  const repository = createRepository(t, {
    "templates/shared-steps.md": "Steps for {{skill}}.\n",
    "skills/tooling/tooling-guidelines-second/SKILL.md": skillFile({
      name: "tooling-guidelines-second",
      description: 'Says "hello": twice',
      version: "2.0.1",
    }),
    "skills/tooling/tooling-guidelines-first/SKILL.md": skillFile({
      name: "tooling-guidelines-first",
      description: "The first",
      version: "1.0.0",
    }),
  });

  const result = repository.run("generate");

  assert.equal(result.exitCode, 0, result.output);
  assert.deepEqual(repository.changedFiles(), [
    ".claude-plugin/marketplace.json",
    "skills/tooling/tooling-guidelines-first/SKILL.md",
    "skills/tooling/tooling-guidelines-second/SKILL.md",
  ]);
  const marketplace = JSON.parse(repository.read(".claude-plugin/marketplace.json"));
  assert.equal(marketplace.name, "patricktree");
  assert.deepEqual(marketplace.plugins, [
    {
      name: "tooling-guidelines-first",
      description: "The first",
      version: "1.0.0",
      source: "./skills/tooling",
      strict: false,
      skills: ["./tooling-guidelines-first"],
    },
    {
      name: "tooling-guidelines-second",
      description: 'Says "hello": twice',
      version: "2.0.1",
      source: "./skills/tooling",
      strict: false,
      skills: ["./tooling-guidelines-second"],
    },
  ]);
});

test("generate works without tooling skills", (t) => {
  const repository = createRepository(t, { "templates/shared-steps.md": "Steps for {{skill}}.\n" });

  const result = repository.run("generate");

  assert.equal(result.exitCode, 0, result.output);
  assert.deepEqual(repository.changedFiles(), [".claude-plugin/marketplace.json"]);
  assert.deepEqual(JSON.parse(repository.read(".claude-plugin/marketplace.json")).plugins, []);
});

test("generate reports skills it cannot use, and writes nothing", (t) => {
  const repository = createRepository(t, unusableSkills);

  const result = repository.run("generate");

  assert.equal(result.exitCode, 1);
  assertUnusableSkillsReported(result.output);
  assert.deepEqual(repository.changedFiles(), []);
});
