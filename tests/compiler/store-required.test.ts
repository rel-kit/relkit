/**
 * `relkit check` fails with `RELKIT_APP_STORE_REQUIRED` for each feature without its store: one
 * case per row of the store table in design section 2 of docker-only-deploy-and-local-defaults.
 */
import { describe, expect, test } from "bun:test";
import { integer, sqliteTable } from "drizzle-orm/sqlite-core";
import { defineAgent } from "relkit/agents";
import { defineBucket } from "relkit/buckets";
import { defineCache } from "relkit/cache";
import { defineEnv } from "relkit/config";
import { defineDatabase, defineEntity, sqlite } from "relkit/database";
import { defineEvent, defineEventFunction } from "relkit/events";
import { defineJob, defineTask } from "relkit/jobs";
import { defineChannel } from "relkit/realtime";
import { z } from "relkit/schema";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import { defineApp } from "../../packages/relkit/src/app/define-app.ts";
import { defineDrizzleService } from "../../packages/drizzle/src/service.ts";
import { inngest } from "../../integrations/packages/inngest/src/index.ts";
import { langchain } from "../../integrations/packages/langchain/src/index.ts";
import { postgres } from "../../integrations/packages/postgres/src/index.ts";
import { redis } from "../../integrations/packages/redis/src/index.ts";
import { s3 } from "../../integrations/packages/s3/src/index.ts";
import { nativeAgentRuntimePackages } from "./native-agent-runtime.fixture.js";

const env = defineEnv({});
const bare = defineApp({ id: "no-stores", env });
const task = defineTask({
  id: "orders.export",
  version: "1",
  input: z.object({}),
  output: z.object({}),
  handler: async () => ({}),
});
const event = defineEvent({ id: "orders.placed", input: z.object({ orderId: z.string() }) });
const consumer = (delivery: "durable" | "ephemeral") =>
  defineEventFunction({
    id: "orders.notify",
    event: "orders.placed" as never,
    delivery,
    handler: async () => {},
  });
const agentOptions = {
  input: z.string(),
  output: z.string(),
  instructions: "Answer.",
  tools: [],
  limits: { maxSteps: 1, maxToolCalls: 1, timeoutMs: 1_000 },
};
const service = defineDrizzleService({
  schema: { records: sqliteTable("records", { id: integer().primaryKey() }) },
});

/**
 * Checks descriptors and returns the store-required messages.
 * @param descriptors - Application and features.
 * @returns The messages of `RELKIT_APP_STORE_REQUIRED` diagnostics.
 */
function missing(descriptors: readonly unknown[]): string[] {
  return normalizeCompilation({
    descriptors: [...descriptors],
    runtimeIntegrationPackages: nativeAgentRuntimePackages,
  })
    .diagnostics.filter((diagnostic) => diagnostic.code === "RELKIT_APP_STORE_REQUIRED")
    .map((diagnostic) => diagnostic.message);
}

describe("a feature without its store fails the check", () => {
  test("database service: needs database, unless client is given", () => {
    expect(missing([bare, service])).toEqual([
      expect.stringContaining("needs database. Add database: { default: postgres() }"),
    ]);
    const withClient = defineDrizzleService({
      schema: { records: sqliteTable("records", { id: integer().primaryKey() }) },
      client: () => ({}) as never,
    });
    expect(missing([bare, withClient])).toEqual([]);
    expect(
      missing([defineApp({ id: "db", env, database: { default: sqlite() } }), service]),
    ).toEqual([]);
  });

  test("database service of relkit/database: needs database, and opens nothing to be checked", () => {
    const Record = defineEntity("Record", (t) => ({ id: t.id() }));
    const entities = defineDatabase({ entities: { records: Record } });
    expect(missing([bare, entities])).toEqual([
      expect.stringContaining("needs database. Add database: { default: postgres() }"),
    ]);
    expect(
      missing([defineApp({ id: "db", env, database: { default: sqlite() } }), entities]),
    ).toEqual([]);
  });

  test("jobs and schedules: need a job service or a Postgres database", () => {
    const job = defineJob({ name: "exportOrders", task });
    expect(missing([bare, task, job])).toEqual([
      'job "exportOrders" needs a job service in providers or a Postgres database. Add database: { default: postgres() } to defineApp.',
    ]);
    expect(
      missing([defineApp({ id: "pg", env, database: { default: postgres() } }), task, job]),
    ).toEqual([]);
    expect(
      missing([defineApp({ id: "ij", env, providers: { inngest: inngest() } }), task, job]),
    ).toEqual([]);
  });

  test("durable event function: needs a Postgres database", () => {
    expect(missing([bare, event, consumer("durable")])).toEqual([
      'event function "orders.notify" is durable and needs a Postgres database. Add database: { default: postgres() } to defineApp, or set delivery: "ephemeral".',
    ]);
  });

  test("ephemeral event function and an event with no durable function: work", () => {
    expect(missing([bare, event, consumer("ephemeral")])).toEqual([]);
    expect(missing([bare, event])).toEqual([]);
  });

  test("caches, realtime and agent state: need cache", () => {
    const cache = defineCache({ id: "orders.prices", key: z.string(), value: z.string() });
    const channel = defineChannel({
      id: "announcements",
      params: z.object({}),
      events: { posted: z.string() },
    });
    const clientAgent = defineAgent({
      id: "assistant",
      runtime: langchain({ model: {} as never }),
      client: { authorize: () => true },
      ...agentOptions,
    } as never);
    expect(missing([bare, cache])).toEqual([
      'cache "orders.prices" needs cache. Add cache: { default: redis() } to defineApp.',
    ]);
    expect(missing([bare, channel])).toEqual([
      'channel "announcements" needs cache. Add cache: { default: redis() } to defineApp.',
    ]);
    expect(missing([bare, clientAgent])).toEqual([
      'agent "assistant" keeps its threads in cache. Add cache: { default: redis() } to defineApp.',
    ]);
    const cached = defineApp({ id: "cached", env, cache: { default: redis() } });
    expect(missing([cached, cache, channel, clientAgent])).toEqual([]);
  });

  test("buckets: need storage", () => {
    const bucket = defineBucket({ id: "assets", visibility: "private" });
    expect(missing([bare, bucket])).toEqual([
      'bucket "assets" needs storage. Add storage: { default: s3() } to defineApp.',
    ]);
    expect(missing([defineApp({ id: "stored", env, storage: { default: s3() } }), bucket])).toEqual(
      [],
    );
  });

  test("agents: need a model in providers, unless the agent brings its own", () => {
    const agent = defineAgent({ id: "helper", runtime: langchain(), ...agentOptions } as never);
    expect(missing([bare, agent])).toEqual([
      expect.stringContaining('agent "helper" needs a model in providers'),
    ]);
    const own = defineAgent({
      id: "own",
      runtime: langchain({ model: {} as never }),
      ...agentOptions,
    } as never);
    expect(missing([bare, own])).toEqual([]);
  });

  test("nothing needs a store: an application with no features checks", () => {
    expect(missing([bare])).toEqual([]);
  });
});
