/** Checks real packed PostgreSQL declarations and preserves failed external consumers. */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BuildCatalog } from "./build-catalog.types.js";
import { readPackedManifest, startRegistry } from "./pack-and-smoke-create-relkit-pack.js";
import { runCommand, type Manifest } from "./pack-and-smoke-create-relkit-support.js";

/**
 * Verifies a standalone PostgreSQL consumer using only actual registry tarballs.
 * @param tarballs - Packed RelKit artifacts, including the generator.
 * @param manifests - Source identities used to validate registry artifact metadata.
 * @returns When installation and strict dependency declaration compilation pass.
 * @remarks Uses an isolated install cache and a patch extracted from the generator
 * archive; no workspace dependency or patch files are copied into the consumer.
 */
export async function verifyPackedPostgresConsumer(
  tarballs: Map<string, string>,
  manifests: Map<string, { directory: string; manifest: Manifest }>,
): Promise<void> {
  const generator = await readPackedManifest(requiredTarball(tarballs, "create-relkit"));
  const catalog = (generator.relkit as { buildCatalog?: BuildCatalog } | undefined)?.buildCatalog;
  if (catalog === undefined) throw new Error("Packed generator has no build catalog.");
  const versions = Object.fromEntries(
    ["relkit", "@relkit/postgres"].map((name) => {
      const entry = manifests.get(name);
      if (entry === undefined) throw new Error(`Missing packed consumer dependency: ${name}`);
      requiredTarball(tarballs, name);
      return [name, entry.manifest.version];
    }),
  );
  const fixture = await mkdtemp(join(tmpdir(), "relkit-packed-postgres-"));
  let server: Awaited<ReturnType<typeof startRegistry>> | undefined;
  let successful = false;
  try {
    await writeFile(
      join(fixture, "package.json"),
      JSON.stringify(postgresManifest(catalog, versions), null, 2) + "\n",
    );
    await writeFile(
      join(fixture, "tsconfig.json"),
      JSON.stringify(postgresTypeScriptProject, null, 2) + "\n",
    );
    await writeFile(join(fixture, "postgres.ts"), postgresProbe);
    server = await startRegistry(fixture, tarballs, manifests);
    const registry = `http://127.0.0.1:${server.port}`;
    await runCommand(
      ["install", "--force", "--no-cache", "--registry", registry],
      fixture,
      registry,
      join(fixture, "install-cache"),
    );
    await runCommand(
      ["node_modules/typescript/bin/tsc", "--project", "tsconfig.json", "--pretty", "false"],
      fixture,
    );
    console.log(
      `Packed PostgreSQL consumer passed (Effect ${catalog.effectVersion}, strict dependency declarations).`,
    );
    successful = true;
  } finally {
    await server?.stop(true);
    if (successful) await rm(fixture, { recursive: true, force: true });
    else console.error(`Retained failed PostgreSQL consumer: ${fixture}`);
  }
}

/** The consumer's packages: the packed relkit and @relkit/postgres, and the catalog's tooling. */
function postgresManifest(catalog: BuildCatalog, versions: Readonly<Record<string, string>>) {
  return {
    name: "relkit-packed-postgres-consumer",
    private: true,
    type: "module",
    dependencies: { ...versions, effect: catalog.effectVersion },
    devDependencies: {
      typescript: catalog.dependencies.typescript,
      "@types/bun": catalog.dependencies["@types/bun"],
    },
  };
}

const postgresTypeScriptProject = {
  compilerOptions: {
    target: "ES2022",
    module: "ESNext",
    moduleResolution: "Bundler",
    strict: true,
    skipLibCheck: false,
    noEmit: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    types: ["bun"],
  },
  files: ["postgres.ts"],
};

/**
 * Requires an artifact before creating a consumer fixture.
 * @param tarballs - Available packed artifacts.
 * @param name - Package whose archive is required.
 * @returns Its archive path.
 */
function requiredTarball(tarballs: ReadonlyMap<string, string>, name: string): string {
  const artifact = tarballs.get(name);
  if (artifact === undefined) throw new Error(`Missing packed consumer dependency: ${name}`);
  return artifact;
}

/**
 * Positive and negative type probes of a `relkit/database` service on a `postgres()` entry and the
 * outbox, compiled with strict dependency declarations: the packed declarations of `relkit` and
 * `@relkit/postgres`, MikroORM's among them, must check with `skipLibCheck: false`.
 */
const postgresProbe = `import { defineApp, defineEnv } from "relkit/config";
import { defineDatabase, defineEntity, sql, type Database, type Row } from "relkit/database";
import { outbox, postgres } from "@relkit/postgres";

export const Order = defineEntity("Order", (t) => ({
  id: t.id(),
  number: t.string().unique(),
  total: t.integer().default(0),
}));
export const database = defineDatabase({ entities: { orders: Order } });
export default defineApp({ env: defineEnv({}), database: { default: postgres() } });

declare const context: Database<typeof database>;
const created: Promise<Row<typeof Order>> = context.orders.insert({ data: { number: "A-1" } });
const page = context.orders.findMany({ where: { total: { $gt: 0 } }, page: 1, perPage: 20 });
const rows: Promise<unknown[]> = context.query(sql\`select 1 as one\`);
const events = outbox(context);
// @ts-expect-error An insert needs every required field.
context.orders.insert({ data: {} });
// @ts-expect-error update takes a primary or unique key.
context.orders.update({ where: { total: 1 }, data: { total: 2 } });
void [created, page, rows, events];
`;
