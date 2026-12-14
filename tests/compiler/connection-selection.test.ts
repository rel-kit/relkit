/**
 * One selection rule for every store (design D24, "One selection rule"): a feature uses the entry
 * its `connection` names, else the entry `default` that can serve it, else the only entry that can;
 * otherwise `relkit check` fails with `RELKIT_CONNECTION_REQUIRED` and lists the names. Each scenario
 * runs on `database`, `cache`, `storage` and the `email` category of `providers`.
 */
import { describe, expect, test } from "bun:test";
import { defineBucket } from "relkit/buckets";
import { defineCache } from "relkit/cache";
import { defineEnv } from "relkit/config";
import { defineDatabase, defineEntity, sqlite } from "relkit/database";
import { defineEmailBehavior } from "relkit/emails/provider";
import { defineJob, defineTask } from "relkit/jobs";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderCapability,
} from "relkit/provider";
import { s } from "relkit/schema";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import { defineApp } from "../../packages/relkit/src/app/define-app.ts";
import { defineEmail } from "../../packages/relkit/src/app/emails.ts";
import { inngest } from "../../integrations/packages/inngest/src/index.ts";
import { postgres } from "../../integrations/packages/postgres/src/index.ts";
import { redis } from "../../integrations/packages/redis/src/index.ts";
import { s3 } from "../../integrations/packages/s3/src/index.ts";

const env = defineEnv({});
const Record = defineEntity("Record", (t) => ({ id: t.id() }));
const mailer = () =>
  defineProviderAdapter({
    integration: defineIntegrationReference("test-mail"),
    capability: defineProviderCapability("email"),
    adapterId: "test-mail",
    connectionContract: defineConnectionContract({}),
    connection: {},
    behavior: defineEmailBehavior({ status: true }),
  });

/** The features of each store, without a connection or naming one. */
const feature = {
  database: (connection?: string) =>
    defineDatabase({ entities: { records: Record }, ...(connection ? { connection } : {}) }),
  cache: (connection?: string) =>
    defineCache({
      id: "orders.prices",
      key: s.string(),
      value: s.string(),
      ...(connection ? { connection } : {}),
    } as never),
  storage: (connection?: string) =>
    defineBucket({
      id: "assets.objects",
      visibility: "private",
      ...(connection ? { connection } : {}),
    } as never),
  email: (connection?: string) =>
    defineEmail({
      id: "orders.receipt",
      input: s.object({}),
      subject: "Receipt",
      ...(connection ? { connection } : {}),
    } as never),
};

/** Two entries of each store's kind, keyed as given; `email` is the category form. */
const entries = (store: keyof typeof feature, keys: readonly string[]) => {
  const make = { database: sqlite, cache: redis, storage: s3, email: mailer }[store] as () => never;
  const map = Object.fromEntries(keys.map((key) => [key, make()]));
  return store === "email" ? { providers: { email: map } } : { [store]: map };
};

/** The graph edge capability of each store's feature; a database service has no edge. */
const capability = { database: undefined, cache: "cache", storage: "bucket", email: "email" };

function check(descriptors: readonly unknown[]) {
  const result = normalizeCompilation({ descriptors: [...descriptors], mode: "production" });
  const selection = result.diagnostics.filter((diagnostic) =>
    ["RELKIT_CONNECTION_REQUIRED", "RELKIT_PROVIDER_PROFILE_UNKNOWN"].includes(diagnostic.code),
  );
  const resolved = (result.graph?.edges ?? [])
    .filter((edge) => edge.kind === "uses-provider-profile")
    .map((edge) => edge.to);
  return { selection, resolved };
}

const run = (store: keyof typeof feature, keys: readonly string[], connection?: string) =>
  check([
    defineApp({ id: "app", env, ...entries(store, keys) } as never),
    feature[store](connection),
  ]);

const stores = ["database", "cache", "storage", "email"] as const;

describe.each(stores)("%s", (store) => {
  const expectEntry = (result: ReturnType<typeof run>, entry: string) => {
    expect(result.selection).toEqual([]);
    if (capability[store] !== undefined)
      expect(result.resolved).toContain(`provider.${capability[store]}.${entry}`);
  };

  test("a named entry", () => {
    expectEntry(run(store, ["default", "live"], "live"), "live");
  });

  test("the only entry", () => {
    expectEntry(run(store, ["transactional"]), "transactional");
  });

  test("the entry default", () => {
    expectEntry(run(store, ["default", "marketing"]), "default");
  });

  test("no choice is possible: RELKIT_CONNECTION_REQUIRED lists both names", () => {
    const { selection } = run(store, ["marketing", "transactional"]);
    expect(selection.map((diagnostic) => diagnostic.code)).toEqual(["RELKIT_CONNECTION_REQUIRED"]);
    expect(selection[0]!.message).toContain(
      'needs a connection: "marketing", "transactional" can serve it, and none is keyed "default"',
    );
  });

  test("a name no entry has stays RELKIT_PROVIDER_PROFILE_UNKNOWN", () => {
    const { selection } = run(store, ["default"], "missing");
    expect(selection.map((diagnostic) => diagnostic.code)).toEqual([
      "RELKIT_PROVIDER_PROFILE_UNKNOWN",
    ]);
  });
});

describe("the entry default cannot serve the feature", () => {
  const task = defineTask({
    id: "orders.export",
    version: "1",
    input: s.object({}),
    output: s.object({}),
    handler: async () => ({}),
  });
  const job = defineJob({ name: "exportOrders", task });

  test("database: a job uses the only Postgres entry beside a SQLite default", () => {
    const application = defineApp({
      id: "db",
      env,
      database: { default: sqlite(), work: postgres() },
    });
    const result = check([application, task, job]);
    expect(result.selection).toEqual([]);
    expect(result.resolved).toContain("provider.job.work");
  });

  test("providers: an email uses the only email entry beside a jobs default", () => {
    const application = defineApp({
      id: "mail",
      env,
      providers: { jobs: { default: inngest() }, email: { marketing: mailer() } },
    });
    const result = check([application, feature.email()]);
    expect(result.selection).toEqual([]);
    expect(result.resolved).toContain("provider.email.marketing");
  });

  test("the job-service rule is unchanged: one job service takes jobs before Postgres", () => {
    const application = defineApp({
      id: "jobs",
      env,
      database: { default: postgres() },
      providers: { jobs: { inngest: inngest() } },
    });
    const result = check([application, task, job]);
    expect(result.selection).toEqual([]);
    expect(result.resolved).toContain("provider.job.inngest");
  });
});
