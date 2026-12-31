import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createRepository, repositoryFiles, skillFile, type TemporaryRepository } from "./temporary-repository.ts";

const folder = "skills/tooling/tooling-guidelines-example";
const skill = "tooling-guidelines-example";

/** A repository whose skill was released with each of the versions, in this order, without changes in between. */
function createReleasedRepository(t: TestContext, ...versions: string[]): TemporaryRepository {
  const repository = createRepository(t, repositoryFiles());
  for (const version of versions) {
    prepareVersion(repository, version, "First version.");
    repository.commit();
    repository.git("tag", `${skill}/v${version}`);
  }
  return repository;
}

/** Writes a version with its changelog entry, as a maintainer does in a pull request. */
function prepareVersion(repository: TemporaryRepository, version: string, entry: string, guidelines?: string): void {
  repository.write(`${folder}/SKILL.md`, skillFile({ version, ...(guidelines === undefined ? {} : { guidelines }) }));
  repository.write(`${folder}/CHANGELOG.md`, `# Changelog\n\n## ${version}\n\n${entry}\n\n## 0.0.1\n\nOlder.\n`);
  assert.equal(repository.run("generate").exitCode, 0);
}

function check(repository: TemporaryRepository): string[] {
  const { exitCode, output } = repository.run("check");
  const problems = output.split("\n").filter((line) => line !== "");
  assert.equal(exitCode, problems.length === 0 ? 0 : 1, output);
  return problems;
}

const changes = {
  major: "### Major Changes\n\n- The state file has a new format.",
  minor: "### Minor Changes\n\n- Something new.",
  patch: "### Patch Changes\n\n- Something clearer.",
};

test("check accepts a released version that is identical to its tag, also when a later one exists", (t) => {
  const repository = createReleasedRepository(t, "1.0.0", "1.0.1");
  assert.deepEqual(check(repository), []);

  repository.git("checkout", "--quiet", `${skill}/v1.0.0`);
  assert.deepEqual(check(repository), []);
});

test("check reports every file that differs from the tag of the version, committed or not", (t) => {
  const repository = createReleasedRepository(t, "1.0.0");
  repository.write(`${folder}/SKILL.md`, repository.read(`${folder}/SKILL.md`).replace("follow it,", "always follow it,"));
  repository.git("rm", "--quiet", "--cached", `${folder}/CHANGELOG.md`);
  repository.commit();
  repository.write(`${folder}/extra fïle.md`, "New.\n");

  const expected = [
    `${skill}: differs from its release tag ${skill}/v1.0.0 (CHANGELOG.md, SKILL.md, extra fïle.md); a change needs a new version`,
  ];
  repository.write(`${folder}/CHANGELOG.md`, "# Changelog\n\n## 1.0.0\n\nEdited.\n");
  assert.deepEqual(check(repository), expected);

  repository.commit();
  assert.deepEqual(check(repository), expected);
});

test("check requires 1.0.0 for a skill without a release tag", (t) => {
  const repository = createRepository(t, repositoryFiles());
  repository.git("tag", "tooling-guidelines-other/v3.0.0");
  repository.git("tag", `${skill}-more/v2.0.0`);
  prepareVersion(repository, "1.0.0", "First version.");
  assert.deepEqual(check(repository), []);

  prepareVersion(repository, "1.0.1", changes.patch);
  assert.deepEqual(check(repository), [
    `${skill}: version 1.0.1 has no release tag before it, so it must be 1.0.0 (if tags are missing here, run \`git fetch --tags\`)`,
  ]);
});

for (const [version, entry] of [
  ["1.10.4", changes.patch],
  ["1.11.0", changes.minor],
  ["1.11.0", `${changes.minor}\n\n${changes.patch}`],
  ["2.0.0", changes.major],
  ["2.0.0", `${changes.patch}\n\n${changes.major}`],
] as const) {
  test(`check accepts ${version} after 1.10.3 with "${entry.split("\n")[0]}" first`, (t) => {
    const repository = createReleasedRepository(t, "1.9.0", "1.10.3", "1.2.0");
    prepareVersion(repository, version, entry);
    assert.deepEqual(check(repository), []);
  });
}

for (const version of ["1.10.5", "1.11.1", "1.12.0", "2.0.1", "3.0.0", "1.9.1"]) {
  test(`check reports ${version} after 1.10.3`, (t) => {
    const repository = createReleasedRepository(t, "1.9.0", "1.10.3");
    prepareVersion(repository, version, changes.patch);
    assert.deepEqual(check(repository), [
      `${skill}: version ${version} is not one step above the latest release 1.10.3; use 1.10.4, 1.11.0 or 2.0.0`,
    ]);
  });
}

test("check reports a new version without its own changelog entry", (t) => {
  const repository = createReleasedRepository(t, "1.0.0");
  prepareVersion(repository, "1.0.1", changes.patch);
  repository.write(`${folder}/CHANGELOG.md`, `# Changelog\n\n## 1.0.0\n\n${changes.patch}\n\n## 1.0.1\n\nWrong order.\n`);
  assert.deepEqual(check(repository), [
    `${skill}: the newest entry in CHANGELOG.md is for 1.0.0, but the version is 1.0.1`,
  ]);
});

for (const [version, entry, step, highest] of [
  ["1.0.1", changes.minor, "patch", '"Minor Changes"'],
  ["1.1.0", `${changes.major}\n\n${changes.minor}`, "minor", '"Major Changes"'],
  ["2.0.0", changes.minor, "major", '"Minor Changes"'],
  ["2.0.0", "### Major Changes\n\n" + changes.patch, "major", '"Patch Changes"'],
  ["1.0.1", "Just text.", "patch", "missing"],
] as const) {
  test(`check reports ${version} after 1.0.0 when the highest change group is ${highest}`, (t) => {
    const repository = createReleasedRepository(t, "1.0.0");
    prepareVersion(repository, version, entry);
    assert.deepEqual(check(repository), [
      `${skill}: ${version} is a ${step} version, but the highest group with changes in its changelog entry is ${highest}`,
    ]);
  });
}

const example = "### `example`: Example\n\n**Do:** it.\n";
const other = "### `other`: Other\n\n**Do:** it.\n";

test("check accepts new and removed guideline IDs in a major version that names them", (t) => {
  const repository = createReleasedRepository(t, "1.0.0");
  prepareVersion(repository, "2.0.0", "### Major Changes\n\n- **`example`: renamed.** It is now `other`.", other);
  assert.deepEqual(check(repository), []);
});

test("check reports added and removed guideline IDs that the major version does not name", (t) => {
  const repository = createReleasedRepository(t, "1.0.0");
  prepareVersion(repository, "2.0.0", `${changes.major}\n\n### Patch Changes\n\n- \`other\` is new.`, other);
  assert.deepEqual(check(repository), [
    `${skill}: the guideline \`other\` is new since 1.0.0, but no entry under "Major Changes" of 2.0.0 names it`,
    `${skill}: the guideline \`example\` is gone since 1.0.0, but no entry under "Major Changes" of 2.0.0 names it`,
  ]);
});

test("check reports a new guideline ID in a minor version", (t) => {
  const repository = createReleasedRepository(t, "1.0.0");
  prepareVersion(repository, "1.1.0", changes.minor, `${example}\n${other}`);
  assert.deepEqual(check(repository), [
    `${skill}: the guideline \`other\` is new since 1.0.0, which needs a major version with an entry that names it`,
  ]);
});

test("check needs no major version when only the title of a guideline changes", (t) => {
  const repository = createReleasedRepository(t, "1.0.0");
  prepareVersion(repository, "1.0.1", changes.patch, example);
  assert.deepEqual(check(repository), []);
});

test("check gives the same result on a branch, in the merge commit of a pull request and on main", (t) => {
  const repository = createReleasedRepository(t, "1.0.0");
  repository.git("checkout", "--quiet", "-b", "change");
  prepareVersion(repository, "1.2.0", changes.patch);
  repository.commit();
  const expected = check(repository);
  assert.equal(expected.length, 1);

  repository.git("checkout", "--quiet", "--detach", "main");
  repository.git("merge", "--quiet", "--no-ff", "--message", "merge", "change");
  assert.deepEqual(check(repository), expected);

  repository.git("checkout", "--quiet", "main");
  repository.git("merge", "--quiet", "change");
  assert.deepEqual(check(repository), expected);
});
