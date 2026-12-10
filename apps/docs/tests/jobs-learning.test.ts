/** Checks authored job/provider guidance and native evidence references through finite synchronous read-only test adapters. */
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { features } from "../scripts/feature-catalog.js";
import { renderRelated } from "../scripts/generate-guides.js";
import { guideGroups, guideRelations } from "../scripts/guide-catalog.js";
import { jobsGuideGroup } from "../scripts/jobs-guide-catalog.js";
import { thinPageLines } from "../lib/thin-pages.js";
const content = resolve(import.meta.dir, "../content");
/** Reads one owned job guide at the native synchronous test boundary.
 * @param page - Jobs page under `docs/build/jobs`, a `guides:` page under `guides/jobs`, or an `integrations:` page.
 * @returns Original guide text; missing input fails the native test.
 */
const read = (page: string) =>
  readFileSync(
    resolve(
      content,
      page.startsWith("guides:")
        ? `guides/jobs/${page.slice("guides:".length)}.mdx`
        : page.startsWith("integrations:")
          ? `docs/integrations/${page.slice("integrations:".length)}.mdx`
          : `docs/build/jobs/${page}.mdx`,
    ),
    "utf8",
  );
test("connects Jobs between Events and Database with source-backed guides", async () => {
  expect(guideGroups.map(({ directory }) => directory).slice(0, 7)).toEqual([
    "docs/learn",
    "docs/concepts",
    "docs/build/services",
    "docs/build/routes",
    "docs/build/events",
    "docs/build/jobs",
    "docs/build/database",
  ]);
  expect((await import("../content/docs/build/jobs/meta.js")).default).toMatchObject({
    title: "Jobs",
    pages: jobsGuideGroup.pages,
  });
  expect(jobsGuideGroup.pages.length).toBeLessThanOrEqual(9);
  expect(
    guideRelations.find(({ path }) => path === "guides/events/react-to-order-events")?.next,
  ).toBeUndefined();
  const relation = guideRelations.find(
    ({ path }) => path === "guides/events/react-to-order-events",
  );
  if (relation === undefined) throw new Error("The first-event guide relation is missing");
  expect(renderRelated(relation)).not.toContain("Next step");
  expect(
    guideRelations.find(({ path }) => path === "docs/build/jobs/troubleshooting")?.next,
  ).toBeUndefined();
  expect(features.find(({ id }) => id === "jobs")?.guide).toBe("docs/build/jobs/index");
  expect(features.find(({ id }) => id === "schedules")?.guide).toBe("docs/build/jobs/schedule");
  for (const page of jobsGuideGroup.pages) {
    const source = read(page);
    expect(source).toContain(`/_snippets/generated/related/docs-build-jobs-${page}.mdx`);
    expect(source.split("\n").length, page).toBeGreaterThanOrEqual(thinPageLines);
    if (page !== "index")
      expect(read("index")).toMatch(new RegExp(`(?:href="|\\]\\()/docs/build/jobs/${page}[")]`));
  }
});
test("teaches task admission and completion using executable documentation sources", async () => {
  const tutorial = read("guides:export-orders-in-the-background");
  for (const path of [
    "apps/docs/examples/export-orders/src/services/orders/tasks/export-orders.task.ts",
    "apps/docs/examples/export-orders/src/services/orders/jobs/export-orders.job.ts",
    "apps/docs/examples/export-orders/src/routes/orders/export/route.ts",
    "apps/docs/examples/export-orders/tests/unit/start-export.function.test.ts",
  ]) {
    expect(tutorial).toContain(path);
  }
  expect(tutorial).toContain("bunx create-relkit@latest my-app --template tasks");
  expect(tutorial).toContain("jobs runs get --run-id");
  expect(tutorial).toContain("bun run check");
  expect(tutorial).toContain("bun run typecheck");
  expect(read("production")).toContain("apps/docs/examples/jobs/send-receipt.migration.test.ts");
  expect(read("testing")).toContain("apps/docs/examples/jobs/queue-receipt.function.test.ts");
  expect(read("testing")).not.toMatch(/test:jobs:/u);
});
test("states current retry, overlap, and provider limits without exactly-once promises", async () => {
  expect(read("retry")).toContain("three attempts");
  expect(read("retry")).toContain("cannot multiply");
  expect(read("schedule")).toContain("provider accepted a write");
  expect(read("schedule")).toContain("does not cancel runs already accepted");
  expect(read("index")).toContain("Managed cloud deployment");
  expect(read("index")).toContain("Postgres (default)");
});
test("provider guides show configuration, real input, registration, and native run evidence", async () => {
  for (const provider of ["inngest", "trigger"]) {
    const page = read(`integrations:${provider}`);
    expect(page).toContain(`providers/${provider}-config.ts`);
    expect(page).toContain(`providers/${provider}-task.ts`);
    expect(page).toContain("providers/export-orders.json");
    expect(page).toContain("jobs list");
    expect(page).toContain("jobs runs get --run-id");
  }
  expect(read("integrations:inngest")).toContain("run.status");
  expect(read("integrations:trigger")).toContain("no proof");
  for (const screenshot of ["jobs-inngest-registered.png", "jobs-inngest-completed.png"]) {
    expect(existsSync(resolve(import.meta.dir, `../public/${screenshot}`))).toBe(true);
    expect(read("integrations:inngest")).toContain(`/${screenshot}`);
  }
  expect(read("integrations:trigger")).toContain("**unverified**");
});
