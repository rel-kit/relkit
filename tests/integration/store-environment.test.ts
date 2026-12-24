/**
 * The startup check of store variables, on graphs the compiler builds: every store with no variable
 * is `RELKIT_PROVIDER_ENV_MISSING`, one with some is `RELKIT_PROVIDER_ENV_INCOMPLETE`, an empty
 * value is unset, only `relkit dev` names the two commands, and two entries may not share a bucket
 * or, for two database services, a database. Messages hold names, never values.
 */
import { describe, expect, test } from "bun:test";
import { defineBucket } from "relkit/buckets";
import { defineCache } from "relkit/cache";
import { defineEnv } from "relkit/config";
import { sqlite } from "relkit/database";
import { storeEnvironmentError } from "relkit/engine";
import { defineEvent, defineEventFunction } from "relkit/events";
import { defineJob, defineTask } from "relkit/jobs";
import { defineNotification } from "relkit/notifications";
import { definePushBehavior } from "relkit/notifications/provider";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderCapability,
} from "relkit/provider";
import { s } from "relkit/schema";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import { defineApp } from "../../packages/relkit/src/app/define-app.ts";
import { postgres } from "../../integrations/packages/postgres/src/index.ts";
import { redis } from "../../integrations/packages/redis/src/index.ts";
import { s3 } from "../../integrations/packages/s3/src/index.ts";

const env = defineEnv({});
const cache = defineCache({ id: "orders.prices", key: s.string(), value: s.string() });
const live = defineCache({
  id: "orders.live",
  connection: "live",
  key: s.string(),
  value: s.string(),
} as never);
const assets = defineBucket({ id: "assets", visibility: "private" });
const receipts = defineBucket({
  id: "receipts",
  connection: "receipts",
  visibility: "private",
} as never);
const task = defineTask({
  id: "orders.export",
  version: "1",
  input: s.object({}),
  output: s.object({}),
  handler: async () => ({}),
});
const job = defineJob({ name: "exportOrders", task });
const event = defineEvent({ id: "orders.placed", input: s.object({ id: s.string() }) });
const consumer = defineEventFunction({
  id: "orders.notify",
  event: "orders.placed" as never,
  handler: async () => {},
});
const S3 = {
  S3_ENDPOINT: "http://127.0.0.1:9000",
  S3_BUCKET: "app",
  S3_REGION: "us-east-1",
};

/**
 * Compiles an application and runs the startup check.
 * @param entries - `defineApp` entries. @param features - Feature descriptors.
 * @param values - Variables. @param options - Database services and dev mode.
 * @returns The error, if any.
 */
function check(
  entries: Record<string, unknown>,
  features: readonly unknown[],
  values: Record<string, string>,
  options: {
    readonly services?: readonly { id: string; connection?: string }[];
    readonly development?: boolean;
  } = {},
) {
  const application = Reflect.apply(defineApp, undefined, [{ id: "stores", env, ...entries }]);
  const { graph } = normalizeCompilation({ descriptors: [application, ...features] });
  return storeEnvironmentError({
    graph: graph!,
    application,
    values,
    databaseServices: options.services ?? [],
    development: options.development ?? false,
  });
}

describe("missing and incomplete variables", () => {
  const entries = {
    cache: { default: redis(), live: redis() },
    database: { default: postgres() },
    storage: { default: s3() },
  };
  const features = [cache, live, assets, task, job];

  test("all unset lists every store and name, without the commands in production", () => {
    const error = check(entries, features, {});
    expect(error?.code).toBe("RELKIT_PROVIDER_ENV_MISSING");
    expect(error?.message.split("\n")).toEqual([
      "  cache.default     needs REDIS_URL",
      "  cache.live        needs LIVE_REDIS_URL or REDIS_URL",
      "  database.default  needs DATABASE_URL",
      "  storage.default   needs S3_BUCKET, S3_ENDPOINT, S3_REGION",
    ]);
  });

  test("relkit dev names relkit docker and docker compose up -d", () => {
    expect(check(entries, features, {}, { development: true })?.message).toEndWith(
      "Run `relkit docker`, then `docker compose up -d`.",
    );
  });

  test("an empty value is unset, and a fallback name serves a named entry", () => {
    const error = check(entries, features, { REDIS_URL: "redis://x", DATABASE_URL: "  ", ...S3 });
    expect(error?.message).toBe("  database.default  needs DATABASE_URL");
  });

  test("partly set is incomplete and names only the missing variables", () => {
    const error = check({ storage: { default: s3() } }, [assets], {
      S3_ENDPOINT: "http://secret-host:9000",
    });
    expect(error?.code).toBe("RELKIT_PROVIDER_ENV_INCOMPLETE");
    expect(error?.message).toContain("storage.default  needs S3_BUCKET, S3_REGION");
    expect(error?.message).not.toContain("secret-host");
  });

  test("the old RELKIT_POSTGRES_URL does not stand in for DATABASE_URL", () => {
    const error = check({ database: { default: postgres() } }, [task, job], {
      RELKIT_POSTGRES_URL: "postgres://x@127.0.0.1/app",
    });
    expect(error?.message).toContain("database.default  needs DATABASE_URL");
  });

  test("every variable set starts", () => {
    expect(
      check(entries, features, {
        REDIS_URL: "redis://x",
        DATABASE_URL: "postgres://x@h/app",
        ...S3,
      }),
    ).toBeUndefined();
  });
});

describe("shared stores", () => {
  test("two storage entries on one endpoint and bucket stop and name the variable to set", () => {
    const entries = { storage: { default: s3(), receipts: s3() } };
    const error = check(entries, [assets, receipts], S3);
    expect(error?.code).toBe("RELKIT_STORAGE_SHARED_BUCKET");
    expect(error?.message).toContain("storage.default and storage.receipts");
    expect(error?.message).toContain("Set RECEIPTS_S3_BUCKET");
    expect(
      check(entries, [assets, receipts], { ...S3, RECEIPTS_S3_BUCKET: "receipts" }),
    ).toBeUndefined();
  });

  test("two database services on one URL stop and name the analytics variable", () => {
    const entries = { database: { default: postgres(), analytics: postgres() } };
    const services = [{ id: "main" }, { id: "reports", connection: "analytics" }];
    const error = check(entries, [], { DATABASE_URL: "postgres://u:p@Db:5432/app" }, { services });
    expect(error?.code).toBe("RELKIT_DATABASE_SHARED");
    expect(error?.message).toContain("database.default and database.analytics");
    expect(error?.message).toContain("Set ANALYTICS_DATABASE_URL.");
    expect(error?.message).not.toContain("u:p");
    const apart = {
      DATABASE_URL: "postgres://u:p@db:5432/app",
      ANALYTICS_DATABASE_URL: "postgres://u:p@db:5432/analytics",
    };
    expect(check(entries, [], apart, { services })).toBeUndefined();
  });

  test("two database services on one file path stop", () => {
    const entries = { database: { default: sqlite(), analytics: sqlite() } };
    const services = [{ id: "main" }, { id: "reports", connection: "analytics" }];
    const error = check(
      entries,
      [],
      { DATABASE_PATH: "./data/app.sqlite", ANALYTICS_DATABASE_PATH: "data//./app.sqlite" },
      { services },
    );
    expect(error?.code).toBe("RELKIT_DATABASE_SHARED");
  });

  test("a push entry's variable is named with its category", () => {
    const beacon = defineProviderAdapter({
      integration: defineIntegrationReference("beacon"),
      capability: defineProviderCapability("push"),
      adapterId: "beacon",
      connectionContract: defineConnectionContract({ key: { sensitive: true } }),
      connection: {},
      behavior: definePushBehavior({ targets: "device", addresses: ["token"] }),
      variables: { key: { name: "BEACON_KEY", type: "secret-string" } },
    });
    const shipped = defineNotification({
      id: "orders.shipped",
      input: s.object({}),
      content: () => ({ title: "Shipped" }),
      channels: { push: true },
    } as never);
    const entries = { providers: { push: { default: beacon } } };
    const error = check(entries, [shipped], {});
    expect(error?.code).toBe("RELKIT_PROVIDER_ENV_MISSING");
    expect(error?.message).toContain("providers.push.default");
    expect(error?.message).toContain("BEACON_KEY");
    expect(check(entries, [shipped], { BEACON_KEY: "key" })).toBeUndefined();
  });

  test("one database service shares its Postgres with jobs and events", () => {
    const entries = { database: { default: postgres() } };
    const features = [task, job, event, consumer];
    expect(
      check(
        entries,
        features,
        { DATABASE_URL: "postgres://u:p@db:5432/app" },
        { services: [{ id: "main" }] },
      ),
    ).toBeUndefined();
  });
});
