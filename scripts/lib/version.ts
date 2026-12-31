export type Version = readonly [major: number, minor: number, patch: number];

/** Only released versions exist here, so there are no suffixes such as `-beta.1`. */
export function parseVersion(text: string): Version | undefined {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(text);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : undefined;
}

export function compareVersions(a: Version, b: Version): number {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

export type Step = "major" | "minor" | "patch";

/** The versions that may follow a release. */
export function nextVersions([major, minor, patch]: Version): Record<Step, string> {
  return {
    patch: `${major}.${minor}.${patch + 1}`,
    minor: `${major}.${minor + 1}.0`,
    major: `${major + 1}.0.0`,
  };
}
