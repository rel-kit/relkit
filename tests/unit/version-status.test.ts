/** Keeps current-status surfaces from calling RelKit pre-1.0 once the release group is at 1.0. */
import { afterAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { releaseVersion } from "../../scripts/breaking-migrations.ts";
import { versionStatusProblems } from "../../scripts/version-status.ts";

const root = resolve(import.meta.dir, "../..");
const fixture = await mkdtemp(join(tmpdir(), "relkit-version-status-"));

afterAll(() => rm(fixture, { recursive: true, force: true }));

async function plant(path: string, text: string): Promise<void> {
  await mkdir(dirname(join(fixture, path)), { recursive: true });
  await writeFile(join(fixture, path), text);
}

await plant(
  "apps/docs/content/docs/faq.mdx",
  "# FAQ\n\nPre-1.0, but you can run a production server today.\nMinor releases can\nstill break Core.\n",
);
await plant("README.md", "# RelKit\n\nRelKit is at 1.0. Core follows semantic versioning.\n");
await plant(
  "apps/docs/content/docs/changelog/0-12.mdx",
  "Pre-1.0: minor releases can break Core.\n",
);
await plant("apps/docs/content/guides/upgrade/relkit-0-9.mdx", "Pre-1.0 upgrade guide.\n");
await plant("CHANGELOG.md", "## 0.9.0\n\nPre-1.0 release.\n");

test("the repository's current-status surfaces agree with its version", async () => {
  const version = await releaseVersion();
  expect(Number(version.split(".")[0])).toBeGreaterThanOrEqual(1);
  expect(await versionStatusProblems(root, version)).toEqual([]);
});

test("a planted pre-1.0 sentence fails at 1.0, also across a line break", async () => {
  expect(await versionStatusProblems(fixture, "1.0.0")).toEqual([
    'apps/docs/content/docs/faq.mdx:3: calls RelKit pre-1.0 ("Pre-1.0")',
    'apps/docs/content/docs/faq.mdx:4: says a minor release can break Core ("Minor releases can\nstill break")',
  ]);
});

test("the changelog, the 0.x upgrade guides and CHANGELOG.md are not read", async () => {
  const problems = await versionStatusProblems(fixture, "2.3.1");
  expect(problems.some((line) => /changelog|upgrade|CHANGELOG/u.test(line))).toBe(false);
});

test("below 1.0 the same sentences are true and pass", async () => {
  expect(await versionStatusProblems(fixture, "0.12.2")).toEqual([]);
});
