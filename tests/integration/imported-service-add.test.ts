/**
 * The import commands on a really built package (design D23, Labs): the `service.ts` that
 * `relkit add service --from` writes type-checks against the package's types and passes the check;
 * an import with entities gets one migration, created and never applied; `relkit add middleware`
 * mounts the import's middleware; and `relkit remove service --drop-tables` writes the drop
 * migration without applying it. Every other flag and error runs on a hand-written package in
 * `tests/generator/add-import*-acceptance.test.ts`.
 */
import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { TSCONFIG } from "../compiler/library-build-fixture.ts";
import { isolateNpmConfig } from "../generator/add-import-fixture.ts";
import { builtPackage, cli, importingApp } from "./imported-service-fixture.ts";

registerCommandCleanup();
isolateNpmConfig();

/** An application whose import of the built package is removed, so the command writes it again. */
async function withoutImport(fixture: string, packageFixture: string): Promise<string> {
  const root = await importingApp(await builtPackage(packageFixture), fixture);
  await rm(join(root, "src/services/payments"), { recursive: true });
  // Offline: the provenance lookup fails at once and only prints a warning.
  await writeFile(join(root, ".npmrc"), "registry=http://127.0.0.1:9/\n");
  return root;
}

/** The tables of the application's SQLite database; none when it was never opened. */
async function tables(root: string): Promise<readonly string[]> {
  const path = join(root, ".relkit/state/app.db");
  if (!existsSync(path)) return [];
  const database = new Database(path, { readonly: true });
  try {
    return database
      .query<{ name: string }, []>("select name from sqlite_master where type = 'table'")
      .all()
      .map((row) => row.name);
  } finally {
    database.close();
  }
}

/** Runs the project's own TypeScript check over its sources and generated types. */
async function typecheck(
  root: string,
): Promise<{ readonly code: number; readonly output: string }> {
  await writeFile(
    join(root, "tsconfig.json"),
    JSON.stringify({
      ...TSCONFIG,
      include: [...TSCONFIG.include, ".relkit/generated/context-registry.d.ts"],
    }),
  );
  const compiler = join(import.meta.dir, "../../node_modules/typescript/bin/tsc");
  const child = Bun.spawn(
    [process.execPath, compiler, "-p", "tsconfig.json", "--pretty", "false"],
    {
      cwd: root,
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const output = await new Response(child.stdout).text();
  return { code: await child.exited, output };
}

test("the service.ts an import writes, with a hook stub and a mounted middleware, type-checks and passes the check", async () => {
  const root = await withoutImport("import-app", "import-package");
  const added = await cli(
    root,
    "add",
    "service",
    "payments",
    "--from",
    "@acme/moyasar",
    "--prop",
    "callbackUrl=https://shop.example.com/callback",
    "--no-routes",
  );
  expect(added.code, added.output).toBe(0);
  const source = await readFile(join(root, "src/services/payments/service.ts"), "utf8");
  expect(source).toContain(
    'throw new Error("Write the getCustomer hook in src/services/payments/service.ts.");',
  );
  const mounted = await cli(
    root,
    "add",
    "middleware",
    "payments.verifySignature",
    "--path",
    "/api/*",
  );
  expect(mounted.code, mounted.output).toBe(0);
  expect(
    await readFile(
      join(root, "src/routes/middleware/payments-verify-signature.middleware.ts"),
      "utf8",
    ),
  ).toContain('defineMiddleware("/api/*", "payments.verifySignature")');
  const prepared = await cli(root, "dev", "--prepare");
  expect(prepared.code, prepared.output).toBe(0);
  const checked = await typecheck(root);
  expect(checked.code, checked.output).toBe(0);
}, 240_000);

test("an import with entities gets one migration, never applied; remove --drop-tables writes the drop", async () => {
  const root = await withoutImport("import-entities-app", "entities-package");
  await writeFile(join(root, ".env"), `DATABASE_PATH=${join(root, ".relkit/state/app.db")}\n`);
  const folder = join(root, "src/services/database/migrations");
  const migrations = async () =>
    existsSync(folder) ? (await readdir(folder)).filter((file) => file.endsWith(".ts")).sort() : [];
  const before = await migrations();
  const added = await cli(
    root,
    "add",
    "service",
    "payments",
    "--from",
    "@acme/moyasar",
    "--no-routes",
    "--no-middleware",
  );
  expect(added.code, added.output).toBe(0);
  const created = await migrations();
  expect(created).toHaveLength(before.length + 1);
  const migration = await readFile(join(folder, created.at(-1)!), "utf8");
  expect(migration).toContain("payments_payments");
  // Created, never applied: the database holds no table of the import.
  expect(await tables(root)).not.toContain("payments_payments");

  const removed = await cli(root, "remove", "service", "payments", "--drop-tables");
  expect(removed.code, removed.output).toBe(0);
  expect(existsSync(join(root, "src/services/payments"))).toBe(false);
  const dropped = await migrations();
  expect(dropped).toHaveLength(created.length + 1);
  expect(removed.output).toContain(
    "Next: Apply the migration that drops its tables with relkit db migrate up.",
  );
  expect(await readFile(join(folder, dropped.at(-1)!), "utf8")).toContain("payments_payments");
  expect(await tables(root)).not.toContain("payments_payments");
}, 240_000);
