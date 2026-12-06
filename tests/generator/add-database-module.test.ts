/**
 * `relkit add database --driver <sqlite | postgres | mysql | mongo>` writes the `database` entry, an entity, the
 * `relkit/database` service and the migration scripts, installs only the driver's RelKit package
 * and has no `orm` option; on an empty app the commands `check`, `db:generate`, `db:migrate`,
 * `build` and `dev` then run with no edit between them.
 */
import { expect } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  add,
  addTest as test,
  linkDependencies,
  project,
  registerAddCleanup,
} from "./add-acceptance-fixture.js";

registerAddCleanup();
const repository = resolve(import.meta.dir, "../..");
const cli = join(repository, "packages/cli/dist/bin.js");

/** Runs the CLI in the app. */
async function relkit(root: string, args: readonly string[], node = false) {
  const child = Bun.spawn([node ? "node" : process.execPath, cli, ...args], {
    cwd: root,
    env: { ...process.env, DATABASE_PATH: "" },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [code, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { code, output: stdout + stderr };
}

for (const node of [false, true])
  test(`sqlite on an empty app: entry, entity, service, scripts, no package; then check, generate, migrate, build, dev (${node ? "Node" : "Bun"})`, async () => {
    const root = await project("minimal");
    const before = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
    await add(root, ["database", "--driver", "sqlite", "--no-install"]);
    const config = await readFile(join(root, "relkit.config.ts"), "utf8");
    expect(config).toContain('import { sqlite } from "relkit/database";');
    expect(config).toContain(
      'database: { "default": sqlite({ path: "./.relkit/state/app.sqlite" }) }',
    );
    expect(await readFile(join(root, "src/services/database/service.ts"), "utf8")).toContain(
      "defineDatabase",
    );
    expect(
      await readFile(join(root, "src/services/database/entities/item.entity.ts"), "utf8"),
    ).toContain('defineEntity("Item"');
    const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
    expect(manifest.dependencies).toEqual(before.dependencies);
    expect(manifest.devDependencies).toEqual(before.devDependencies);
    expect(manifest.scripts["db:generate"]).toBe("relkit db migrate create");
    expect(manifest.scripts["db:migrate"]).toBe("relkit db migrate up");
    await linkDependencies(root);
    for (const args of [
      ["check"],
      ["db", "migrate", "create"],
      ["db", "migrate", "up"],
      ["build"],
    ]) {
      const run = await relkit(root, args, node);
      expect(run.code, `${args.join(" ")}\n${run.output}`).toBe(0);
    }
    const port = node ? 3462 : 3460;
    const dev = Bun.spawn([node ? "node" : process.execPath, cli, "dev", "--port", String(port)], {
      cwd: root,
      env: { ...process.env, DATABASE_PATH: "" },
      stdout: "pipe",
      stderr: "pipe",
    });
    try {
      let ready = false;
      for (let attempt = 0; attempt < 60 && !ready; attempt++) {
        await Bun.sleep(500);
        ready = await fetch(`http://127.0.0.1:${port}/healthz`)
          .then((response) => response.ok)
          .catch(() => false);
      }
      expect(ready).toBe(true);
    } finally {
      dev.kill();
      await dev.exited;
    }
  }, 120_000);

test("postgres installs @relkit/postgres only and reuses an existing entry; a different driver is refused", async () => {
  const root = await project("minimal");
  await add(root, ["database", "--driver", "postgres", "--no-install"]);
  const config = await readFile(join(root, "relkit.config.ts"), "utf8");
  expect(config).toContain('import { postgres } from "@relkit/postgres";');
  expect(config).toContain('database: { "default": postgres() }');
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  expect(Object.keys(manifest.dependencies)).toContain("@relkit/postgres");
  expect(
    Object.keys(manifest.dependencies).filter((name: string) => /mikro|pg$/u.test(name)),
  ).toEqual([]);

  const withEntry = await project("minimal");
  const path = join(withEntry, "relkit.config.ts");
  const authored = await readFile(path, "utf8");
  await writeFile(
    path,
    `import { sqlite } from "relkit/database";\n${authored.replace("defineApp({", "defineApp({\n  database: { default: sqlite() },")}`,
  );
  await add(withEntry, ["database", "--driver", "sqlite", "--no-install"]);
  expect((await readFile(path, "utf8")).match(/database:/gu)).toHaveLength(1);
  await expect(
    add(withEntry, ["database", "--driver", "postgres", "--no-install"]),
  ).rejects.toThrow();
}, 60_000);

test("mysql installs @relkit/mysql only, writes the entry and lists MYSQL_URL", async () => {
  const root = await project("minimal");
  await add(root, ["database", "--driver", "mysql", "--no-install"]);
  const config = await readFile(join(root, "relkit.config.ts"), "utf8");
  expect(config).toContain('import { mysql } from "@relkit/mysql";');
  expect(config).toContain('database: { "default": mysql() }');
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  expect(Object.keys(manifest.dependencies)).toContain("@relkit/mysql");
  expect(
    Object.keys(manifest.dependencies).filter((name: string) => /mikro|mysql2/u.test(name)),
  ).toEqual([]);
  expect(await readFile(join(root, ".env.example"), "utf8")).toContain("MYSQL_URL=");
}, 60_000);

test("mongo installs @relkit/mongodb only, writes the entry and lists MONGO_URL", async () => {
  const root = await project("minimal");
  await add(root, ["database", "--driver", "mongo", "--no-install"]);
  const config = await readFile(join(root, "relkit.config.ts"), "utf8");
  expect(config).toContain('import { mongo } from "@relkit/mongodb";');
  expect(config).toContain('database: { "default": mongo() }');
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  expect(Object.keys(manifest.dependencies)).toContain("@relkit/mongodb");
  expect(
    Object.keys(manifest.dependencies).filter((name: string) => /mikro|^mongodb$/u.test(name)),
  ).toEqual([]);
  expect(await readFile(join(root, ".env.example"), "utf8")).toContain("MONGO_URL=");
  const entity = await readFile(
    join(root, "src/services/database/entities/item.entity.ts"),
    "utf8",
  );
  expect(entity).toContain('id: t.id("objectId")');
}, 60_000);
