import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";

const scripts = path.join(import.meta.dirname, "..", "scripts");

type CommandResult = { exitCode: number | null; output: string };

/** A small Git repository with only the files a test names, all committed. */
export type TemporaryRepository = {
  write(file: string, text: string): void;
  read(file: string): string;
  /** Absolute path of a file in the repository. */
  path(file: string): string;
  git(...args: string[]): string;
  commit(): void;
  /** Files that differ from the last commit, including new ones. */
  changedFiles(): string[];
  run(command: "generate" | "check" | "build-releases", environment?: NodeJS.ProcessEnv): CommandResult;
};

export function createRepository(t: TestContext, files: Record<string, string>): TemporaryRepository {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "tooling-skills-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const repository: TemporaryRepository = {
    write(file, text) {
      const target = path.join(root, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, text);
    },
    read: (file) => fs.readFileSync(path.join(root, file), "utf8"),
    path: (file) => path.join(root, file),
    git(...args) {
      const result = spawnSync("git", args, { cwd: root, encoding: "utf8", env: gitEnvironment() });
      if (result.status !== 0) {
        throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
      }
      return result.stdout;
    },
    commit() {
      repository.git("add", "--all");
      repository.git("commit", "--quiet", "--allow-empty", "--message", "test");
    },
    changedFiles: () =>
      repository
        .git("status", "--porcelain", "--untracked-files=all")
        .split("\n")
        .filter((line) => line !== "")
        .map((line) => line.slice(3))
        .sort(),
    run(command, environment = {}) {
      const result = spawnSync(process.execPath, [path.join(scripts, `${command}.ts`)], {
        cwd: root,
        encoding: "utf8",
        env: { ...gitEnvironment(), ...environment },
      });
      return { exitCode: result.status, output: result.stdout + result.stderr };
    },
  };

  repository.git("init", "--quiet", "--initial-branch=main");
  for (const [file, text] of Object.entries(files)) {
    repository.write(file, text);
  }
  repository.commit();
  return repository;
}

/** Keeps the machine's Git settings, and the repository of a surrounding Git hook, out of the tests. */
function gitEnvironment(): NodeJS.ProcessEnv {
  const environment = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")));
  return {
    ...environment,
    GIT_CONFIG_GLOBAL: os.devNull,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.com",
  };
}

/** A `SKILL.md` as a maintainer writes it, before `generate` filled in the shared steps. */
export function skillFile({
  name = "tooling-guidelines-example",
  description = "Example guidelines",
  version = "1.0.0",
}: { name?: string; description?: string; version?: string } = {}): string {
  return `---
name: ${name}
description: ${JSON.stringify(description)}
metadata:
  version: "${version}"
---

# Tooling guidelines

<!-- generated-steps:start -->
<!-- generated-steps:end -->

## Guidelines

### \`example\`: Follow the example

**Do:** follow it, because it is an example.
`;
}
