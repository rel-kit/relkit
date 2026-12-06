/** Proves layout-aware history ownership, actual Git ignores and scaffold-only side effects. */
import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { readdir } from "node:fs/promises";
import { project, add, registerAddCleanup } from "./add-acceptance-fixture.js";

registerAddCleanup();

async function webFiles(root: string): Promise<Record<string, string>> {
  const files = new Bun.Glob("web/**/*").scan({ cwd: root, onlyFiles: true });
  const result: Record<string, string> = {};
  for await (const file of files)
    result[file] = createHash("sha256")
      .update(new Uint8Array(await Bun.file(join(root, file)).arrayBuffer()))
      .digest("hex");
  return result;
}

/**
 * Asserts the side effects neither add may have and the single database boundary.
 * @param root - Project root.
 */
async function expectScaffoldOnly(root: string) {
  expect(await Bun.file(join(root, "scripts/migrate.ts")).exists()).toBe(false);
  expect(await Bun.file(join(root, ".relkit/state/app.sqlite")).exists()).toBe(false);
  expect(await Bun.file(join(root, ".env")).exists()).toBe(false);
  expect(
    (await readdir(join(root, "src/services"))).filter((name) => name === "database"),
  ).toHaveLength(1);
  expect(await webFiles(root)).toEqual({});
  expect(await Bun.file(join(root, "src/services/auth/better-auth.ts")).exists()).toBe(true);
}

test("an auth-created Drizzle history uses the selected owner for every dialect", async () => {
  for (const dialect of ["sqlite", "postgresql", "mysql"]) {
    const root = await project("minimal");
    await add(root, ["auth", "--database-dialect", dialect, "--no-install"]);
    const config = await Bun.file(join(root, "drizzle.config.ts")).text();
    expect(config).toContain('out: "./src/services/database/migrations"');
    expect(
      JSON.parse(await Bun.file(join(root, "package.json")).text()).scripts["db:migrate"],
    ).toBe("relkit db migrate");
    await expectScaffoldOnly(root);
  }
});

test("auth reuses a relkit/database service and its history for every driver", async () => {
  for (const [driver, dialect] of [
    ["sqlite", "sqlite"],
    ["postgres", "postgresql"],
  ] as const) {
    const root = await project("minimal");
    await add(root, ["database", "--driver", driver, "--no-install"]);
    const history = join(root, "src/services/database/migrations/Migration20260101000000.ts");
    await Bun.write(history, "// preserve existing history\n");
    const service = await Bun.file(join(root, "src/services/database/service.ts")).text();
    await add(root, ["auth", "--database-dialect", dialect, "--no-install"]);
    expect(await Bun.file(join(root, "drizzle.config.ts")).exists()).toBe(false);
    expect(
      JSON.parse(await Bun.file(join(root, "package.json")).text()).scripts["db:migrate"],
    ).toBe("relkit db migrate up");
    expect(await Bun.file(join(root, "src/services/database/service.ts")).text()).toBe(service);
    expect(await Bun.file(history).text()).toBe("// preserve existing history\n");
    await expectScaffoldOnly(root);
  }
});

test("all maintained templates ignore framework state/secrets/database files and retain SQL/metadata", async () => {
  for (const template of ["minimal", "api", "agent", "fullstack", "tasks"]) {
    const root = await project(template);
    const frontend = await webFiles(root);
    // tasks already has a Postgres entry, which the service reuses; only SQLite ignores *.sqlite.
    const sqlite = template !== "tasks";
    await add(root, ["database", "--driver", sqlite ? "sqlite" : "postgres", "--no-install"]);
    expect(await webFiles(root)).toEqual(frontend);
    const init = Bun.spawn(["git", "init", "--quiet", root], { stdout: "pipe", stderr: "pipe" });
    expect(await init.exited).toBe(0);
    for (const [path, ignored] of [
      [".relkit/future-output/probe", true],
      [".env", true],
      [".env.local", true],
      ["local.sqlite", sqlite],
      ["local.sqlite-wal", sqlite],
      [".env.example", false],
      ["src/services/database/migrations/20260101000000_test/migration.sql", false],
      ["src/services/database/migrations/20260101000000_test/snapshot.json", false],
    ] as const) {
      await Bun.write(join(root, path), "probe\n");
      const child = Bun.spawn(["git", "check-ignore", "--quiet", "--no-index", path], {
        cwd: root,
        stdout: "pipe",
        stderr: "pipe",
      });
      expect(await child.exited, `${template}: ${path}`).toBe(ignored ? 0 : 1);
    }
  }
}, 15000);
