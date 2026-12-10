/**
 * Reads the date a release was published from the repository `CHANGELOG.md`, so the versioning
 * page states when `1.0.0` was released without an edit after the version pull request merges.
 * The version script writes the date into the release heading: `## 1.0.0 (2026-12-11)`.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const changelogFile = fileURLToPath(new URL("../../../CHANGELOG.md", import.meta.url));

/**
 * Finds the date in a release's changelog heading.
 * @param changelog - Contents of `CHANGELOG.md`.
 * @param version - The release, such as `1.0.0`.
 * @returns The date as `YYYY-MM-DD`, or undefined while the release is not in the changelog.
 */
export function releaseDate(changelog: string, version: string): string | undefined {
  const escaped = version.replaceAll(".", "\\.");
  const heading = new RegExp(`^## ${escaped} \\((\\d{4}-\\d{2}-\\d{2})\\)`, "mu").exec(changelog);
  return heading?.[1];
}

/**
 * Renders the versioning page's release line for `1.0.0`.
 * @param changelog - Contents of `CHANGELOG.md`; the repository's file by default.
 * @returns One line of Markdown.
 */
export function releaseDateSnippet(changelog = readFileSync(changelogFile, "utf8")): string {
  const date = releaseDate(changelog, "1.0.0");
  return date === undefined
    ? "RelKit 1.0.0 is on its way: merging its version pull request publishes it.\n"
    : `RelKit 1.0.0 was released on ${date}.\n`;
}
