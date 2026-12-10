/** Checks that the versioning page reads the date `1.0.0` was released from the changelog heading the version script writes. */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { releaseDate, releaseDateSnippet } from "../scripts/release-date.js";

const fixture = readFileSync(
  new URL("./fixtures/release-date/CHANGELOG.md", import.meta.url),
  "utf8",
);

test("the release date comes from the release's changelog heading", () => {
  expect(releaseDate(fixture, "1.0.0")).toBe("2026-12-11");
  expect(releaseDate(fixture, "1.0.1")).toBe("2027-01-04");
  expect(releaseDate(fixture, "0.14.1")).toBeUndefined();
  expect(releaseDateSnippet(fixture)).toBe("RelKit 1.0.0 was released on 2026-12-11.\n");
});

test("before the version pull request the page says 1.0.0 is not published yet", () => {
  const unreleased =
    "# Changelog\n\n## Unreleased\n\nRelKit 1.0.0 is the first stable release.\n\n## 0.14.1\n";
  expect(releaseDate(unreleased, "1.0.0")).toBeUndefined();
  expect(releaseDateSnippet(unreleased)).toContain("merging its version pull request publishes it");
});
