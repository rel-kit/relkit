/**
 * 0.3: the dev-loop benchmark's 100-function app, once as generated and once with 30 MikroORM entities in a
 * database module that functions of every service use. Measures reload p95 under `relkit dev`, and the peak
 * memory of `relkit check` and of the project's own `tsc`. Run with Bun: `REPO=<checkout> bun src/bench-dev-loop.ts <out dir>`.
 */
import { mkdirSync, symlinkSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const repo = process.env.REPO!;
const outDir = resolve(process.argv[2] ?? "bench");
const spike = resolve(import.meta.dir, "..");
const { generateBenchmarkApp } = await import(`${repo}/scripts/dev-loop-benchmark/app-generator.ts`);
const { measurePeakMemory } = await import(`${repo}/scripts/dev-loop-benchmark/memory-measure.ts`);
const { measureReloads } = await import(`${repo}/scripts/dev-loop-benchmark/reload-measure.ts`);
const cli = join(repo, "packages/cli/dist/bin.js");
const ENTITIES = 30;

const entitySource = (index: number) => `import { defineEntity, p } from "@mikro-orm/core";
${index > 0 ? `import { Entity${index - 1} } from "./e${index - 1}.entity.js";\n` : ""}
export const Entity${index} = defineEntity({
  name: "Entity${index}",
  properties: {
    id: p.integer().primary().autoincrement(),
    name: p.string().unique(),
    status: p.enum(["draft", "active", "archived"]).default("draft"),
    amount: p.decimal().nullable(),
    payload: p.json<{ tags: string[] }>().nullable(),
    active: p.boolean().default(true),
    createdAt: p.datetime().onCreate(() => new Date()),
${index > 0 ? `    parent: p.manyToOne(Entity${index - 1}).nullable(),\n` : ""}  },
});
`;

const addEntities = (root: string) => {
  const write = (file: string, text: string) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  for (let index = 0; index < ENTITIES; index += 1) write(`src/platform/database/entities/e${index}.entity.ts`, entitySource(index));
  write("src/platform/database/bun-sqlite-dialect.ts", readFileSync(join(spike, "src/bun-sqlite-dialect.ts"), "utf8"));
  const imports = Array.from({ length: ENTITIES }, (_, i) => `import { Entity${i} } from "./entities/e${i}.entity.js";`).join("\n");
  write("src/platform/database/orm.ts", `import { MikroORM } from "@mikro-orm/core";
import { SqliteDriver } from "@mikro-orm/sql";
import { BunSqliteDialect } from "./bun-sqlite-dialect.js";
${imports}

export const entities = [${Array.from({ length: ENTITIES }, (_, i) => `Entity${i}`).join(", ")}];
export const orm = await MikroORM.init({ driver: SqliteDriver, dbName: ":memory:", driverOptions: new BunSqliteDialect(":memory:"), entities });
await orm.schema.create();
`);
  // Function 1 of every service reads through the ORM, so every service's graph holds the entities.
  for (let service = 0; service < 10; service += 1) {
    const index = service * 10 + 1;
    write(`src/services/s${service}/functions/f${index}.function.ts`, `import { defineFunction } from "relkit";
import { z } from "zod";
import { orm } from "@app/platform/database/orm.js";
import { Entity${service} } from "@app/platform/database/entities/e${service}.entity.js";

export default defineFunction({
  input: z.object({}),
  output: z.object({ message: z.string() }),
  handler: async () => ({ message: "f${index} " + (await orm.em.fork().count(Entity${service})) }),
});
`);
  }
  for (const name of ["@mikro-orm", "kysely"]) symlinkSync(join(spike, "node_modules", name), join(root, "node_modules", name), "dir");
};

const measure = async (label: string, withEntities: boolean) => {
  const app = generateBenchmarkApp(repo, join(outDir, label), 100);
  if (withEntities) addEntities(app.root);
  const environment = { ...process.env, NO_COLOR: "1" };
  const check = await measurePeakMemory([process.execPath, cli, "check"], app.root, environment);
  const tsc = await measurePeakMemory([process.execPath, join(app.root, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.json"], app.root, environment);
  if (check.exitCode !== 0 || tsc.exitCode !== 0) throw new Error(`${label}: check ${check.exitCode}, tsc ${tsc.exitCode}`);
  const reload = await measureReloads(app, { cli, saves: 20, startDeadlineMs: 120_000, saveDeadlineMs: 60_000, injectDelayMs: 0 });
  const mib = (bytes: number) => Math.round((bytes / 1_048_576) * 10) / 10;
  return { label, checkPeakMib: mib(check.peakBytes), tscPeakMib: mib(tsc.peakBytes), addedMib: mib(check.peakBytes - tsc.peakBytes), reload };
};

if (process.env.DRY) {
  const app = generateBenchmarkApp(repo, join(outDir, "dry"), 100);
  addEntities(app.root);
  console.log(app.root);
  process.exit(0);
}
const results = [await measure("baseline", false), await measure("entities-30", true)];
console.log(JSON.stringify({ host: `${process.platform}/${process.arch}`, bun: Bun.version, results }, null, 1));
