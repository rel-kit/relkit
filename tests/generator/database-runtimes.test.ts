/**
 * A database added with `relkit add database` runs on every Tier 1 runtime: for each driver the
 * generated project passes `relkit check` on Node (built CLI, Bun hand-off disabled) and on Bun,
 * the SQLite migration scripts run on Node with no variable set, and the generated Postgres
 * service migrates on both runtimes against a throwaway local database (skipped when `psql` cannot
 * reach a server). Node runs need `turbo run build --filter=@relkit/cli`.
 */
import { expect, test as nativeTest } from "bun:test";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  add,
  addTest as test,
  linkDependencies,
  project,
  registerAddCleanup,
  withoutStarterExports,
} from "./add-acceptance-fixture.js";
import { runOn } from "./database-runtimes.fixture.js";

registerAddCleanup();
const repository = resolve(import.meta.dir, "../..");
const postgres =
  Bun.spawnSync(["psql", "-h", "localhost", "-d", "postgres", "-Atc", "select 1"], {
    stdout: "ignore",
    stderr: "ignore",
  }).exitCode === 0;

/**
 * Generates a minimal project with a database of one driver and its packages linked.
 * @param driver - Database driver.
 * @returns Project root.
 */
async function databaseProject(driver: "sqlite" | "postgres") {
  const root = await project("minimal");
  await add(root, ["database", "--driver", driver, "--no-install"]);
  await linkDependencies(root);
  return root;
}

for (const driver of ["sqlite", "postgres"] as const) {
  test(`a generated ${driver} service imports nothing runtime-specific and checks on Node and Bun`, async () => {
    const root = await databaseProject(driver);
    const env = { DATABASE_URL: "postgres://relkit@127.0.0.1:1/unused" };
    for (const runtime of ["node", "bun"] as const) {
      const result = await runOn(runtime, root, ["check", "--project-root", root, "--json"], env);
      expect(result.code, `${runtime}: ${result.stdout}${result.stderr}`).toBe(0);
      expect(withoutStarterExports(root, JSON.parse(result.stdout).diagnostics)).toEqual([]);
    }
    const service = await readFile(join(root, "src/services/database/service.ts"), "utf8");
    expect(service).not.toMatch(/["'](?:bun|bun:[^"']+|node:[^"']+)["']/u);
    const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
    expect(manifest.scripts["db:generate"]).toBe("relkit db migrate create");
    const names = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
    expect(names.filter((name) => /^pg$|mysql2/u.test(name))).toEqual([]);
    expect(names.includes("@relkit/postgres")).toBe(driver === "postgres");
  }, 90_000);
}

test("the generated SQLite scripts generate and migrate on Node into the entry's path", async () => {
  const root = await databaseProject("sqlite");
  const env = { DATABASE_PATH: undefined } as unknown as Record<string, string>;
  const create = await runOn("node", root, ["--json", "db", "migrate", "create"], env);
  expect(create.code, create.stdout + create.stderr).toBe(0);
  const up = await runOn("node", root, ["--json", "db", "migrate", "up"], env);
  expect(up.code, up.stdout + up.stderr).toBe(0);
  expect(JSON.parse(up.stdout).applied).toHaveLength(1);
  expect(await Bun.file(join(root, ".relkit/state/app.sqlite")).exists()).toBe(true);
}, 90_000);

(postgres ? test : nativeTest.skip)(
  "the generated Postgres service migrates on Node and on Bun",
  async () => {
    const database = `relkit_g09_${process.pid}_${Date.now()}`;
    expect(Bun.spawnSync(["createdb", "-h", "localhost", database]).exitCode).toBe(0);
    try {
      const root = await databaseProject("postgres");
      const env = { DATABASE_URL: `postgres://localhost:5432/${database}` };
      const create = await runOn("bun", root, ["--json", "db", "migrate", "create"], env);
      expect(create.code, create.stdout + create.stderr).toBe(0);
      const applied = { node: 1, bun: 0 };
      for (const runtime of ["node", "bun"] as const) {
        const up = await runOn(runtime, root, ["--json", "db", "migrate", "up"], env);
        expect(up.code, `${runtime}: ${up.stdout}${up.stderr}`).toBe(0);
        expect(JSON.parse(up.stdout).applied, runtime).toHaveLength(applied[runtime]);
      }
      const count = Bun.spawnSync([
        "psql",
        "-h",
        "localhost",
        "-d",
        database,
        "-Atc",
        "select count(*) from items",
      ]);
      expect(count.stdout.toString().trim()).toBe("0");
    } finally {
      Bun.spawnSync(["dropdb", "-h", "localhost", "--if-exists", database]);
    }
  },
  90_000,
);

test("the built CLI exists for the Node runs", async () => {
  expect(await Bun.file(join(repository, "packages/cli/dist/bin.js")).exists()).toBe(true);
});
