export type Problem = {
  /** The tooling skill, or the file if the problem belongs to no single skill. */
  subject: string;
  reason: string;
};

/** Prints all problems and makes the command fail if there are any. */
export function reportProblems(problems: Problem[]): void {
  for (const { subject, reason } of problems) {
    console.error(`${subject}: ${reason}`);
  }
  if (problems.length > 0) {
    process.exitCode = 1;
  }
}
