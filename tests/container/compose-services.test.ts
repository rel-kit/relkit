/**
 * The `compose.yaml` that `relkit docker` writes gives usable stores as soon as
 * `docker compose up -d --wait` returns: Postgres takes a connection and `create extension vector`,
 * MySQL takes a connection and a write,
 * Redis answers, and every MinIO bucket folder takes and serves an object. No retry follows the
 * wait. The services publish on free loopback ports, as the creation checks start them.
 */
import { afterEach, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inspect } from "node:util";
import {
  composeServices,
  composeSource,
  envLocalSource,
} from "../../packages/cli/src/commands/docker-compose-files.ts";
import { startCompose } from "../../scripts/dev-readiness/compose-services.ts";

const cleanups: (() => Promise<void>)[] = [];
// Stopping a service, MongoDB Atlas Local above all, can take longer than the default hook limit of 5 s.
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
}, 120_000);

/**
 * Reads the values of `.env.local`.
 * @param root - Project root. @returns Each name and value.
 */
async function envLocal(root: string): Promise<Record<string, string>> {
  const text = await readFile(join(root, ".env.local"), "utf8");
  return Object.fromEntries(
    text.split("\n").flatMap((line) => {
      const match = /^([A-Z_][A-Z0-9_]*)=(.*)$/u.exec(line);
      return match === null ? [] : [[match[1]!, match[2]!]];
    }),
  );
}

test("every store of the generated compose.yaml is usable right after up --wait", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-compose-services-"));
  cleanups.push(() => rm(root, { recursive: true, force: true }));
  const services = composeServices({
    postgres: true,
    redis: true,
    buckets: ["default", "receipts"],
  });
  await writeFile(join(root, "compose.yaml"), composeSource(services));
  await writeFile(
    join(root, ".env.local"),
    envLocalSource(
      undefined,
      services.flatMap((service) => service.variables),
    ).text,
  );
  const started = Date.now();
  const stop = await startCompose(root);
  cleanups.push(stop);
  console.log(`docker compose up -d --wait took ${Date.now() - started} ms`);
  const env = await envLocal(root);

  const sql = new Bun.SQL(env.DATABASE_URL!);
  try {
    await sql`create extension vector`;
    const [row] = await sql`select '[1,2,3]'::vector <-> '[1,2,4]'::vector as distance`;
    expect(Number(row.distance)).toBe(1);
  } finally {
    await sql.close();
  }

  const redis = new Bun.RedisClient(env.REDIS_URL!);
  try {
    await redis.set("relkit:compose", "ready");
    expect(await redis.get("relkit:compose")).toBe("ready");
  } finally {
    redis.close();
  }

  for (const bucket of [env.S3_BUCKET!, env.RECEIPTS_S3_BUCKET!]) {
    const s3 = new Bun.S3Client({
      endpoint: env.S3_ENDPOINT!,
      bucket,
      region: env.S3_REGION!,
      accessKeyId: env.S3_ACCESS_KEY_ID!,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
    });
    await s3.write("probe.txt", `stored in ${bucket}`);
    expect(await s3.file("probe.txt").text()).toBe(`stored in ${bucket}`);
  }
}, 300_000);

test("the MySQL service of the generated compose.yaml takes a connection right after up --wait", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-compose-mysql-"));
  cleanups.push(() => rm(root, { recursive: true, force: true }));
  const services = composeServices({ postgres: false, mysql: true, redis: false, buckets: [] });
  expect(services.map((service) => service.name)).toEqual(["mysql"]);
  await writeFile(join(root, "compose.yaml"), composeSource(services));
  await writeFile(
    join(root, ".env.local"),
    envLocalSource(
      undefined,
      services.flatMap((service) => service.variables),
    ).text,
  );
  const stop = await startCompose(root);
  cleanups.push(stop);
  const env = await envLocal(root);
  const sql = new Bun.SQL({ url: env.MYSQL_URL!, allowPublicKeyRetrieval: true });
  try {
    await sql`create table probe (id int primary key)`;
    await sql`insert into probe values (1)`;
    const [row] = await sql`select count(*) as n from probe`;
    expect(Number(row.n)).toBe(1);
  } finally {
    await sql.close();
  }
}, 300_000);

test("the MongoDB service of the generated compose.yaml is a replica set that takes a transaction after up --wait", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-compose-mongo-"));
  cleanups.push(() => rm(root, { recursive: true, force: true }));
  const services = composeServices({ postgres: false, mongo: true, redis: false, buckets: [] });
  expect(services.map((service) => service.name)).toEqual(["mongo"]);
  await writeFile(join(root, "compose.yaml"), composeSource(services));
  await writeFile(
    join(root, ".env.local"),
    envLocalSource(
      undefined,
      services.flatMap((service) => service.variables),
    ).text,
  );
  const stop = await startCompose(root);
  cleanups.push(stop);
  const env = await envLocal(root);
  // relkit/database refuses a standalone server, so opening the service proves a replica set.
  const { defineDatabase, defineEntity } = await import("relkit/database");
  const { activateDatabaseService } = await import("relkit/database/server");
  const Probe = defineEntity("Probe", (t) => ({ id: t.id("objectId"), name: t.string() }));
  // A driver failure can reach the runner with no printable message; name it and its cause.
  const named = (step: string) => (error: unknown) => {
    throw new Error(`MongoDB ${step} failed: ${inspect(error, { depth: 4 })}`);
  };
  const active = await activateDatabaseService(defineDatabase({ entities: { probes: Probe } }), {
    connection: { entry: "default", adapterId: "mongo", url: env.MONGO_URL! },
    mongoDriver: () => import("../../integrations/packages/mongodb/src/database/index.ts"),
  }).catch(named("open"));
  try {
    await active.context.transaction((tx) => tx.probes.insert({ data: { name: "one" } }));
    expect(await active.context.probes.count()).toBe(1);
  } catch (error) {
    named("probe")(error);
  } finally {
    await active.close();
  }
}, 300_000);
