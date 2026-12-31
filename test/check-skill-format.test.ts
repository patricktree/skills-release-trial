import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createRepository, repositoryFiles, skillFile } from "./temporary-repository.ts";

/** The problems that `check` reports for a repository with one tooling skill, which is complete except for `skill`. */
function check(t: TestContext, skill: Parameters<typeof skillFile>[0], edit = (text: string) => text): string[] {
  const repository = createRepository(t, repositoryFiles(skill));
  repository.run("generate");
  const file = "skills/tooling/tooling-guidelines-example/SKILL.md";
  repository.write(file, edit(repository.read(file)));
  const { exitCode, output } = repository.run("check");
  const problems = output.split("\n").filter((line) => line !== "");
  assert.equal(exitCode, problems.length === 0 ? 0 : 1, output);
  return problems;
}

test("check reports a name that differs from the skill's folder", (t) => {
  assert.deepEqual(check(t, { name: "tooling-guidelines-other" }), [
    "tooling-guidelines-example: `name` in the frontmatter is `tooling-guidelines-other`, not the name of the folder",
  ]);
});

test("check accepts a description of 1,024 characters and reports a longer one", (t) => {
  assert.deepEqual(check(t, { description: "ü".repeat(1023) + "🙂" }), []);
  assert.deepEqual(check(t, { description: "x".repeat(1025) }), [
    "tooling-guidelines-example: `description` in the frontmatter has 1025 characters; at most 1024 are allowed",
  ]);
});

for (const version of ["1.0", "v1.0.0", "1.0.0-beta.1", "01.0.0"]) {
  test(`check reports the invalid version ${version}`, (t) => {
    assert.deepEqual(check(t, { version }), [
      `tooling-guidelines-example: \`metadata.version\` in the frontmatter is \`${version}\`, not a version such as 1.2.3`,
    ]);
  });
}

test("check reports all problems of a frontmatter with a missing field", (t) => {
  const problems = check(t, { name: "other", version: "1" }, (text) => text.replace(/^description: .*\n/m, ""));

  assert.equal(problems.length, 3, problems.join("\n"));
  assert.match(problems.join("\n"), /`description`.*missing/);
  assert.match(problems.join("\n"), /`name`.*folder/);
  assert.match(problems.join("\n"), /`metadata\.version`.*not a version/);
});

test("check accepts guidelines with further parts and code blocks that contain headings", (t) => {
  const guidelines = `Introduction.

### \`first-one\`: Use \`this\`: always

**Do:** use it.

\`\`\`\`md
### Not a guideline
\`\`\`
## Not a section
\`\`\`\`

**Avoid:** anything else.

  ~~~sh
  # A comment
  ~~~

### \`second\`: Second

Text before it.

**Do:** the same.
`;
  assert.deepEqual(check(t, { guidelines }), []);
});

for (const heading of [
  "### Title without an ID",
  "### `Not_Kebab`: Title",
  "### `no-colon` Title",
  "### `no-title`:",
  "#### `wrong-level`: Title",
  "## `wrong-level`: Title",
]) {
  test(`check reports the guideline heading "${heading}"`, (t) => {
    const guidelines = `### \`example\`: Example\n\n**Do:** it.\n\n${heading}\n\n**Do:** it.\n`;
    assert.deepEqual(check(t, { guidelines }), [
      `tooling-guidelines-example: the heading "${heading}" does not have the form "### \`<id>\`: <Title>"`,
    ]);
  });
}

test("check reports a guideline ID that is used twice", (t) => {
  const guidelines = "### `same`: One\n\n**Do:** it.\n\n### `same`: Two\n\n**Do:** it.\n";
  assert.deepEqual(check(t, { guidelines }), [
    "tooling-guidelines-example: the guideline ID `same` is used more than once",
  ]);
});

test('check reports each guideline without a "Do"', (t) => {
  const guidelines =
    "### `none`: None\n\n**Avoid:** it.\n\n### `only-in-code`: Code\n\n```md\n**Do:** it.\n```\n\n### `fine`: Fine\n\n**Do:** it.\n";
  assert.deepEqual(check(t, { guidelines }), [
    'tooling-guidelines-example: the guideline `none` has no "**Do:**"',
    'tooling-guidelines-example: the guideline `only-in-code` has no "**Do:**"',
  ]);
});

test('check reports a skill without the section "Guidelines"', (t) => {
  assert.deepEqual(check(t, {}, (text) => text.replace("## Guidelines", "## Advice")), [
    'tooling-guidelines-example: SKILL.md has no section "## Guidelines"',
  ]);
});

/** The problems with a changelog, in a skill that is otherwise complete. */
function checkChangelog(t: TestContext, changelog: string | undefined): string[] {
  const files = repositoryFiles();
  delete files["skills/tooling/tooling-guidelines-example/CHANGELOG.md"];
  const repository = createRepository(t, {
    ...files,
    ...(changelog === undefined ? {} : { "skills/tooling/tooling-guidelines-example/CHANGELOG.md": changelog }),
  });
  repository.run("generate");
  return repository
    .run("check")
    .output.split("\n")
    .filter((line) => line !== "");
}

test("check reports a missing and an empty changelog", (t) => {
  assert.deepEqual(checkChangelog(t, undefined), ["tooling-guidelines-example: CHANGELOG.md does not exist"]);
  assert.deepEqual(checkChangelog(t, "# Changelog\n"), [
    "tooling-guidelines-example: CHANGELOG.md has no entry for a version",
  ]);
});

test("check accepts the six kinds of major changes, and major changes with a plain title", (t) => {
  const kinds = ["added", "changed", "removed", "renamed", "split", "merged"];
  const entries = kinds.map((kind) => `- **\`some-id\`: ${kind}.** Why.\n\n  - **Clean up:** nothing.\n`).join("\n");
  assert.deepEqual(
    checkChangelog(t, `# Changelog\n\n## 1.0.0\n\n### Major Changes\n\n${entries}\n- **New format.** Why.\n`),
    [],
  );
});

test("check reports major changes that start with an ID but use none of the six kinds", (t) => {
  const changelog = `# Changelog

## 1.0.0

### Major Changes

- **\`one\`: replaced.** Why.
- \`two\` is new.
- **\`three\`: added.** Why.

### Patch Changes

- \`four\` is clearer.
`;
  assert.deepEqual(
    checkChangelog(t, changelog),
    ["one", "two"].map(
      (id) =>
        `tooling-guidelines-example: the major change of \`${id}\` in 1.0.0 does not start with "**\`${id}\`: <kind>.**", where the kind is added, changed, removed, renamed, split or merged`,
    ),
  );
});

test("check reports a change group with another name", (t) => {
  assert.deepEqual(checkChangelog(t, "# Changelog\n\n## 1.0.0\n\n### Major changes\n\n- Something.\n"), [
    'tooling-guidelines-example: "### Major changes" in the changelog entry for 1.0.0 is not "Major Changes", "Minor Changes" or "Patch Changes"',
  ]);
});
