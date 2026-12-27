/**
 * Checks the release rule for breaking changesets. From 1.0 each names a `relkit migrate` rule
 * through the upgrade guide section it links, unless it says `No code changes`: a fixture with an
 * uncovered, a page-only, an unlinked and a patch-level breaking change fails. Before 1.0 each
 * shows its old and new form instead, and needs no rule. The repository's own changesets pass at
 * the repository's version.
 */
import { expect, test } from "bun:test";
import { join, resolve } from "node:path";
import {
  breakingMigrationProblems,
  releaseVersion,
  ruleAnchors,
} from "../../scripts/breaking-migrations.ts";

const fixture = join(import.meta.dir, "fixtures/breaking-migrations");
const root = resolve(import.meta.dir, "../..");

test("fails on breaking changesets without a relkit migrate rule or guide section", async () => {
  const problems = await breakingMigrationProblems({
    changesets: join(fixture, "changesets"),
    guides: join(fixture, "guides"),
    ruleAnchors: new Set(["error-ids"]),
    version: "1.2.0",
  });
  expect(problems).toEqual([
    "no-link.md: breaking change has no migration guide link.",
    "no-rule.md: #problem-details is not the guide section of any relkit migrate rule. Add the rule, or say `No code changes` when applications have nothing to rewrite.",
    "page-only.md: link the migration guide section of this change (/guides/upgrade/<page>#<section>).",
    "patch.md: a breaking change needs a minor or major release, not a patch.",
    "some-code-changes.md: #problem-details is not the guide section of any relkit migrate rule. Add the rule, or say `No code changes` when applications have nothing to rewrite.",
  ]);
});

test("before 1.0 a breaking changeset passes with its new form and no migration rule", async () => {
  const problems = await breakingMigrationProblems({
    changesets: join(fixture, "pre-one-zero"),
    guides: join(fixture, "guides"),
    ruleAnchors: new Set(),
    version: "0.12.2",
  });
  expect(problems).toEqual([
    "no-new-form.md: breaking change does not show the new form (Before: `old` After: `new`).",
    "no-prefix.md: breaking change does not show the new form (Before: `old` After: `new`).",
  ]);
});

test("from 1.0 the new form alone does not replace the migration rule", async () => {
  const problems = await breakingMigrationProblems({
    changesets: join(fixture, "pre-one-zero"),
    guides: join(fixture, "guides"),
    ruleAnchors: new Set(),
    version: "1.0.0",
  });
  expect(problems).toContain(
    "shows-new-form.md: link the migration guide section of this change (/guides/upgrade/<page>#<section>).",
  );
});

test("from 2.0 a breaking change needs a major release", async () => {
  const problems = await breakingMigrationProblems({
    changesets: join(fixture, "changesets"),
    guides: join(fixture, "guides"),
    ruleAnchors: new Set(["error-ids"]),
    version: "2.1.0",
  });
  expect(problems).toContain("covered.md: from 2.0, a breaking change needs a major release.");
  expect(problems).toContain("patch.md: from 2.0, a breaking change needs a major release.");
});

test("at 1.0.0 a breaking changeset needs a guide link and a rule, and passes with both", async () => {
  const problems = await breakingMigrationProblems({
    changesets: join(fixture, "one-zero"),
    guides: join(fixture, "guides"),
    ruleAnchors: new Set(["error-ids"]),
    version: "1.0.0",
  });
  expect(problems).toEqual([
    "without-rule-and-guide.md: link the migration guide section of this change (/guides/upgrade/<page>#<section>).",
  ]);
});

test("the repository's breaking changesets each have a rule and a guide section", async () => {
  const problems = await breakingMigrationProblems({
    changesets: join(root, ".changeset"),
    guides: join(root, "apps/docs/content"),
    ruleAnchors: await ruleAnchors(),
    version: await releaseVersion(),
  });
  expect(problems).toEqual([]);
});
