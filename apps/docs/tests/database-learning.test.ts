/** Checks authored database guidance and grouped native examples through finite synchronous read-only source assertions. */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { apiPackages } from "../scripts/documentation-catalog.js";
import { databaseGuideGroup } from "../scripts/database-guide-catalog.js";
import { features } from "../scripts/feature-catalog.js";
import { guideGroups, guideRelations } from "../scripts/guide-catalog.js";
const content = resolve(import.meta.dir, "../content");
/** Reads one owned database guide at the native synchronous test boundary.
 * @param page - Database guide path selected by this suite.
 * @returns Original guide text; missing input fails the native test.
 */
const read = (page: string) =>
  readFileSync(
    resolve(
      content,
      page === "first-database"
        ? "guides/database/register-users-in-a-transaction.mdx"
        : `docs/modules/database/${page}.mdx`,
    ),
    "utf8",
  );
test("connects Database guides and the generated relkit/database reference", async () => {
  const groups = guideGroups.map(({ directory }) => directory);
  expect(
    groups.slice(groups.indexOf("docs/build/jobs"), groups.indexOf("docs/modules/storage") + 1),
  ).toEqual([
    "docs/build/jobs",
    "docs/modules/database",
    "docs/build/auth",
    "docs/modules/storage",
  ]);
  expect((await import("../content/docs/modules/database/meta.js")).default).toMatchObject({
    title: "Database",
    pages: databaseGuideGroup.pages,
  });
  expect(apiPackages).toContain("database");
  expect(features.find(({ id }) => id === "database")?.guide).toBe("docs/modules/database/index");
  expect(
    guideRelations.find(({ path }) => path === "docs/build/jobs/troubleshooting")?.next,
  ).toBeUndefined();
  expect(
    guideRelations.find(({ path }) => path === "guides/database/register-users-in-a-transaction")
      ?.next,
  ).toBeUndefined();
  for (const page of databaseGuideGroup.pages) {
    const source = read(page);
    expect((source.match(/^## .+$/gm) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(source).toContain(`/_snippets/generated/related/docs-modules-database-${page}.mdx`);
    if (page !== "index") expect(read("index")).toContain(`](/docs/modules/database/${page})`);
  }
});
test("uses application workflows and relkit db migrate rather than SQL bootstrap or test snippets", async () => {
  const tutorial = read("first-database");
  expect(tutorial).toContain("existing RelKit app");
  for (const path of [
    "relkit.config.ts",
    "src/services/database/service.ts",
    "src/services/database/entities/user.entity.ts",
    "src/services/database/entities/membership.entity.ts",
    "src/services/users/functions/list-users.function.ts",
    "src/services/users/service.ts",
    "src/routes/users/route.ts",
    "src/services/users/functions/register-member.function.ts",
    "src/services/users/functions/update-user-email.function.ts",
  ])
    expect(tutorial).toContain(`examples/data-model/${path}`);
  expect(tutorial).toContain("bun run check");
  expect(tutorial).toContain("bun run typecheck");
  expect(tutorial).toContain("bun test tests/registration.test.ts");
  expect(read("migrations")).toContain("relkit db migrate create");
  expect(read("migrations")).toContain("relkit db migrate up");
  expect(read("migrations")).toContain("server/migrate.js");
  expect(read("testing")).toContain("examples/data-model/tests/migrations.test.ts");
  for (const page of databaseGuideGroup.pages) {
    const source = read(page);
    expect(source).not.toMatch(/lang="sql"|```sql|\bCREATE TABLE\b|sqlite\.exec/i);
    if (page !== "testing") expect(source).not.toMatch(/\.\.\/\.\.\/examples\/[^\n]+\.test\.ts/);
  }
  const service = readFileSync(
    resolve(import.meta.dir, "../../../examples/data-model/src/services/database/service.ts"),
    "utf8",
  );
  expect(service).not.toMatch(/\.exec\(|create table/i);
});
test("states validation, override, transaction, and lifecycle boundaries", async () => {
  expect(read("index")).toContain("never installs or imports it");
  expect(read("define")).toContain("Mark one with\n`default: true`");
  expect(read("define")).toContain("pool: { max }");
  expect(read("queries")).toContain("RELKIT_DB_WRITE_KEY");
  expect(read("queries")).toContain("RELKIT_DB_FILTER_UNDEFINED");
  expect(read("queries")).toContain("MikroORM's own query formats");
  expect(read("overrides")).toContain("not a complete soft-delete or access-control policy");
  expect(read("transactions")).toContain("returns a declared error");
  expect(read("transactions")).toContain("at most once");
  expect(read("testing")).toContain("createTestDatabase");
});
test("explains entity schemas and Better Auth's generated entities", async () => {
  const schemas = read("generated-schemas");
  for (const name of ["schema.row", "schema.insert", "schema.update", "schema.id", "schema.page"])
    expect(schemas).toContain(name);
  expect(schemas).toContain("not the complete argument wrapper");
  expect(schemas).toContain("does not run these schemas");
  expect(read("transactions")).toContain(
    "src/services/users/functions/register-member.function.ts",
  );
  const auth = (page: string) =>
    readFileSync(resolve(content, `docs/build/auth/${page}.mdx`), "utf8");
  expect(auth("index")).toMatch(/`database` and `basePath` options are\s+reserved/);
  expect(auth("better-auth")).toContain("relkit auth generate");
  expect(auth("customization")).toContain("RELKIT_AUTH_ENTITIES_STALE");
});
