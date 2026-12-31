import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { test, type TestContext } from "node:test";
import { createRepository, skillFile, type TemporaryRepository } from "./temporary-repository.ts";

const environment = { GITHUB_REPOSITORY: "someone/some-skills" };

function createSkills(t: TestContext): TemporaryRepository {
  return createRepository(t, {
    ".gitignore": "dist/\n",
    "skills/tooling/first/SKILL.md": skillFile({ name: "first", description: "The first: one", version: "1.0.0" }),
    "skills/tooling/first/CHANGELOG.md": "# Changelog\n\n## 1.0.0\n\nThe first version.\n",
    "skills/tooling/second/SKILL.md": skillFile({ name: "second", description: "The second", version: "2.1.0" }),
    "skills/tooling/second/CHANGELOG.md": `# Changelog

## 2.1.0

### Minor Changes

- Something new.

## 2.0.0

### Major Changes

- Something old.
`,
    "skills/tooling/second/references/more.md": "More.\n",
  });
}

function sha256(file: string): string {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function tar(...args: string[]): string {
  const result = spawnSync("tar", args, { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test("build-releases gives every version an index of all skills that links to its own archives", (t) => {
  const repository = createSkills(t);

  const result = repository.run("build-releases", environment);

  assert.equal(result.exitCode, 0, result.output);
  for (const [release, encodedTag] of [
    ["first/v1.0.0", "first%2Fv1.0.0"],
    ["second/v2.1.0", "second%2Fv2.1.0"],
  ]) {
    const assets = `dist/releases/${release}/assets`;
    assert.deepEqual(fs.readdirSync(repository.path(assets)).sort(), ["first.tar.gz", "index.json", "second.tar.gz"]);
    assert.deepEqual(JSON.parse(repository.read(`${assets}/index.json`)), {
      $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
      skills: [
        {
          name: "first",
          type: "archive",
          description: "The first: one",
          url: `https://github.com/someone/some-skills/releases/download/${encodedTag}/first.tar.gz`,
          digest: `sha256:${sha256(repository.path(`${assets}/first.tar.gz`))}`,
        },
        {
          name: "second",
          type: "archive",
          description: "The second",
          url: `https://github.com/someone/some-skills/releases/download/${encodedTag}/second.tar.gz`,
          digest: `sha256:${sha256(repository.path(`${assets}/second.tar.gz`))}`,
        },
      ],
    });
  }
  assert.deepEqual(repository.changedFiles(), []);
});

test("build-releases packs the committed files of a skill, always into the same archive", (t) => {
  const repository = createSkills(t);
  const archive = "dist/releases/first/v1.0.0/assets/second.tar.gz";
  repository.run("build-releases", environment);
  const digest = sha256(repository.path(archive));
  repository.write("skills/tooling/second/untracked.md", "Not committed.\n");
  repository.git("commit", "--quiet", "--allow-empty", "--message", "unrelated", "--date", "2020-01-01T00:00:00Z");

  repository.run("build-releases", environment);

  assert.equal(sha256(repository.path(archive)), digest);
  assert.deepEqual(
    tar("-tzf", repository.path(archive)).split("\n").filter((entry) => entry !== "" && !entry.endsWith("/")).sort(),
    ["CHANGELOG.md", "SKILL.md", "references/more.md"],
  );
  assert.equal(tar("-xzOf", repository.path(archive), "references/more.md"), "More.\n");
});

test("build-releases takes the text of a release from the changelog entry of its version", (t) => {
  const repository = createSkills(t);

  repository.run("build-releases", environment);

  assert.equal(repository.read("dist/releases/first/v1.0.0/notes.md"), "The first version.\n");
  assert.equal(repository.read("dist/releases/second/v2.1.0/notes.md"), "### Minor Changes\n\n- Something new.\n");
});

test("build-releases reports every version without a changelog entry, and builds nothing", (t) => {
  const repository = createSkills(t);
  repository.run("build-releases", environment);
  repository.write("skills/tooling/first/SKILL.md", skillFile({ name: "first", version: "1.0.1" }));
  repository.write("skills/tooling/third/SKILL.md", skillFile({ name: "third" }));
  repository.commit();

  const result = repository.run("build-releases", environment);

  assert.equal(result.exitCode, 1);
  assert.match(result.output, /^first: .*CHANGELOG\.md.*1\.0\.1/m);
  assert.match(result.output, /^third: .*CHANGELOG\.md.*1\.0\.0/m);
  assert.equal(fs.existsSync(repository.path("dist/releases")), false);
});

test("build-releases builds nothing without tooling skills", (t) => {
  const repository = createRepository(t, { "README.md": "No skills yet.\n" });

  const result = repository.run("build-releases", environment);

  assert.equal(result.exitCode, 0, result.output);
  assert.deepEqual(repository.changedFiles(), []);
});
