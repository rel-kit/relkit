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
  "# FAQ\n\nPre-1.0, but you can run a production server today.\nCore follows\nsemantic versioning.\n",
);
await plant(
  ".github/pull_request_template.md",
  "## Review checklist (stop-doing rules until 1.0)\n\nUntil Core\nreaches 1.0, review rejects it.\n",
);
await plant("README.md", "# RelKit\n\nRelKit is at 1.0. A minor release can break Core.\n");
await plant(
  "apps/docs/content/docs/changelog/0-12.mdx",
  "From 1.0, Core follows semantic versioning.\n",
);
await plant("apps/docs/content/guides/upgrade/relkit-0-9.mdx", "Pre-1.0 upgrade guide.\n");
await plant("CHANGELOG.md", "## 0.9.0\n\nPre-1.0 release.\n");

test("the repository's current-status surfaces agree with its version", async () => {
  const version = await releaseVersion();
  expect(Number(version.split(".")[0])).toBeGreaterThanOrEqual(1);
  expect(await versionStatusProblems(root, version)).toEqual([]);
});

test("planted pre-1.0 and until-1.0 sentences fail at 1.0, also across a line break", async () => {
  expect(await versionStatusProblems(fixture, "1.0.0")).toEqual([
    '.github/pull_request_template.md:1: says a rule lasts until 1.0 ("until 1.0")',
    '.github/pull_request_template.md:3: says a rule lasts until 1.0 ("Until Core\nreaches 1.0")',
    'apps/docs/content/docs/faq.mdx:3: calls RelKit pre-1.0 ("Pre-1.0")',
    'apps/docs/content/docs/faq.mdx:4: says Core follows semantic versioning ("Core follows\nsemantic versioning")',
  ]);
});

test("the changelog, the 0.x upgrade guides and CHANGELOG.md are not read", async () => {
  const problems = await versionStatusProblems(fixture, "2.3.1");
  expect(problems.some((line) => /changelog|upgrade|CHANGELOG/u.test(line))).toBe(false);
});

test("below 1.0 the same sentences are true and pass", async () => {
  expect(await versionStatusProblems(fixture, "0.12.2")).toEqual([]);
});
