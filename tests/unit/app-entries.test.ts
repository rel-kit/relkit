/**
 * The entries of `defineApp`: variable names from the key, the profiles each entry becomes, the
 * selection rule, the conflicts `relkit check` reports, and the removed keys and sources.
 */
import { describe, expect, test } from "bun:test";
import { defineApp, defineEnv, env } from "relkit/config";
import { resolveProviderConnection } from "relkit/provider";
// The integrations are read from their own packages, which declare `relkit`.
import { inngest } from "../../integrations/packages/inngest/src/index.ts";
import { postgres } from "../../integrations/packages/postgres/src/index.ts";
import { redis } from "../../integrations/packages/redis/src/index.ts";
import { s3 } from "../../integrations/packages/s3/src/index.ts";
import { trigger } from "../../integrations/packages/trigger/src/index.ts";
import { langchainModel } from "@relkit/langchain";

const app = (options: Record<string, unknown>) =>
  Reflect.apply(defineApp, undefined, [{ env: defineEnv({}), ...options }]) as Record<
    string,
    { readonly profiles: Record<string, { readonly adapter: Record<string, unknown> }> }
  > & { readonly defaults: Record<string, string> };

const variable = (application: ReturnType<typeof app>, capability: string, key: string) =>
  application[capability]!.profiles[key]!.adapter.connection as Record<string, unknown>;

const resolve = (
  application: ReturnType<typeof app>,
  capability: string,
  key: string,
  values: Record<string, string>,
) =>
  resolveProviderConnection(application[capability]!.profiles[key]!.adapter as never, {
    profile: key,
    values,
  });

describe("variable names come from the entry key", () => {
  test("the entry default reads the plain name", () => {
    const application = app({ cache: { default: redis() } });
    expect(variable(application, "cache", "default").url).toMatchObject({
      name: "REDIS_URL",
    });
    expect(resolve(application, "cache", "default", { REDIS_URL: "redis://a" })).toEqual({
      url: "redis://a",
    });
  });

  test("a named key reads <KEY>_<NAME>, then the plain name", () => {
    const application = app({ cache: { default: redis(), live: redis() } });
    expect(variable(application, "cache", "live").url).toMatchObject({
      name: "LIVE_REDIS_URL",
      fallback: "REDIS_URL",
    });
    expect(
      resolve(application, "cache", "live", { LIVE_REDIS_URL: "redis://live", REDIS_URL: "x" }),
    ).toEqual({ url: "redis://live" });
    expect(resolve(application, "cache", "live", { REDIS_URL: "redis://plain" })).toEqual({
      url: "redis://plain",
    });
  });

  test("a hyphenated key is upper snake case for every S3 name", () => {
    const application = app({ storage: { "agent-workspace": s3() } });
    const connection = variable(application, "bucket", "agent-workspace");
    expect(connection.bucketName).toMatchObject({
      name: "AGENT_WORKSPACE_S3_BUCKET",
      fallback: "S3_BUCKET",
    });
    expect(connection.endpoint).toMatchObject({ name: "AGENT_WORKSPACE_S3_ENDPOINT" });
    expect(connection.secretAccessKey).toMatchObject({
      name: "AGENT_WORKSPACE_S3_SECRET_ACCESS_KEY",
      fallback: "S3_SECRET_ACCESS_KEY",
    });
  });

  test("two keys that give one prefix are a conflict", () => {
    expect(() => app({ cache: { "live-feed": redis(), live_feed: redis() } })).toThrow(
      "cache.live-feed and cache.live_feed both read LIVE_FEED_*",
    );
  });

  test("an explicit option replaces the name", () => {
    const application = app({ cache: { live: redis({ url: env.secret("FEED_URL") }) } });
    expect(variable(application, "cache", "live").url).toMatchObject({ name: "FEED_URL" });
  });

  test("sqlite-free Postgres: database work reads WORK_DATABASE_URL, then DATABASE_URL", () => {
    const application = app({ database: { work: postgres() } });
    expect(variable(application, "job", "work").url).toMatchObject({
      name: "WORK_DATABASE_URL",
      fallback: "DATABASE_URL",
    });
  });

  test("a providers entry reads <KEY>_<NAME>, then <NAME>; the entry default <NAME> only", () => {
    const application = app({ providers: { default: inngest(), jobs: trigger() } });
    expect(variable(application, "job", "jobs").baseUrl).toMatchObject({
      name: "JOBS_TRIGGER_API_URL",
      fallback: "TRIGGER_API_URL",
    });
    expect(variable(application, "job", "default").baseUrl).toMatchObject({
      name: "INNGEST_BASE_URL",
    });
    expect(
      variable(application, "job", "default").baseUrl as Record<string, unknown>,
    ).not.toHaveProperty("fallback");
  });

  test("two job services of one function without options read their own names", () => {
    const application = app({ providers: { a: inngest(), b: inngest() } });
    expect(variable(application, "job", "a").baseUrl).toMatchObject({ name: "A_INNGEST_BASE_URL" });
    expect(variable(application, "job", "b").baseUrl).toMatchObject({ name: "B_INNGEST_BASE_URL" });
  });

  test("two providers keys that give one prefix are still a conflict", () => {
    expect(() => app({ providers: { "live-jobs": inngest(), live_jobs: inngest() } })).toThrow(
      "providers.live_jobs and providers.live-jobs both read LIVE_JOBS_* variables",
    );
    expect(() =>
      app({ providers: { "live-jobs": inngest(), live_jobs: trigger() } }),
    ).not.toThrow();
  });
});

describe("entries become the capability profiles named by their keys", () => {
  test("one Redis serves caches, realtime and agent state", () => {
    const application = app({ cache: { default: redis() } });
    for (const [capability, adapterId] of [
      ["cache", "redis"],
      ["realtime", "redis-realtime"],
      ["agent-state", "redis-agent-state"],
    ] as const)
      expect(application[capability]!.profiles.default!.adapter.adapterId).toBe(adapterId);
  });

  test("one Postgres runs jobs and events, and is the database", () => {
    const application = app({ database: { default: postgres() } });
    expect(application.job!.profiles.default!.adapter.adapterId).toBe("postgres-job");
    expect(application.event!.profiles.default!.adapter.adapterId).toBe("postgres-event");
    expect(application.database!.profiles.default!.adapter.adapterId).toBe("postgres");
  });

  test("storage holds buckets, providers hold job services and models", () => {
    const application = app({
      storage: { assets: s3() },
      providers: { inngest: inngest(), gpt: langchainModel({ model: "openai:gpt-5" }) },
    });
    expect(Object.keys(application.bucket!.profiles)).toEqual(["assets"]);
    expect(Object.keys(application.job!.profiles)).toEqual(["inngest"]);
    expect(Object.keys(application.model!.profiles)).toEqual(["gpt"]);
  });
});

describe("the selection rule", () => {
  test("the entry default, else the only entry", () => {
    expect(app({ cache: { default: redis(), live: redis() } }).defaults.cache).toBe("default");
    expect(app({ cache: { live: redis() } }).defaults.cache).toBe("live");
    expect(app({ cache: { a: redis(), b: redis() } }).defaults.cache).toBeUndefined();
  });

  test("one job service takes jobs before a Postgres database", () => {
    const application = app({
      database: { default: postgres() },
      providers: { inngest: inngest() },
    });
    expect(application.defaults.job).toBe("inngest");
    expect(application.defaults.event).toBe("default");
    expect(Object.keys(application.job!.profiles)).toEqual(["default", "inngest"]);
  });

  test("two job services need a name", () => {
    const application = app({
      providers: { a: inngest(), b: trigger() },
    });
    expect(application.defaults.job).toBeUndefined();
  });

  test("a model is found by agents", () => {
    expect(
      app({ providers: { gpt: langchainModel({ model: "openai:gpt-5" }) } }).defaults.model,
    ).toBe("gpt");
  });

  test("a job service may not share a key with a Postgres entry", () => {
    expect(() =>
      app({ database: { default: postgres() }, providers: { default: inngest() } }),
    ).toThrow(
      expect.objectContaining({
        code: "RELKIT_APP_ENTRY_NAME_CONFLICT",
        message: "database.default and providers.default both run jobs.",
        failure: expect.objectContaining({
          fix: { text: 'Rename providers.default, for example to "inngest".' },
        }),
      }),
    );
    expect(() =>
      app({
        database: { default: postgres() },
        providers: { default: langchainModel({ model: "openai:gpt-5" }) },
      }),
    ).not.toThrow();
  });
});

describe("a job service needs its address", () => {
  test("a start without INNGEST_BASE_URL, or with only the old override, names it", () => {
    const application = app({ providers: { jobs: inngest() } });
    expect(() => resolve(application, "job", "jobs", {})).toThrow("INNGEST_BASE_URL");
    expect(() =>
      resolve(application, "job", "jobs", { RELKIT_INNGEST_BASE_URL: "http://127.0.0.1:8288" }),
    ).toThrow('requires binding value "JOBS_INNGEST_BASE_URL" or "INNGEST_BASE_URL"');
    expect(
      resolve(application, "job", "jobs", { INNGEST_BASE_URL: "http://inngest:8288" }),
    ).toMatchObject({ baseUrl: "http://inngest:8288" });
  });

  test("a start without TRIGGER_API_URL names it", () => {
    const application = app({ providers: { jobs: trigger() } });
    expect(() => resolve(application, "job", "jobs", {})).toThrow("TRIGGER_API_URL");
  });
});

describe("removed keys and sources name the replacement", () => {
  for (const [key, replacement] of [
    ["bucket", "storage: { default: s3() }"],
    ["jobs", "database: { default: postgres() }"],
    ["event", "database: { default: postgres() }"],
    ["realtime", "Channels use cache: { default: redis() }"],
    ["agent-state", "cache: { default: redis() }"],
    ["model", "providers"],
    ["defaults", "connection"],
    ["deployment", "relkit docker"],
  ] as const)
    test(key, () => {
      expect(() => app({ [key]: {} })).toThrow(`"${key}" is not a defineApp key.`);
      expect(() => app({ [key]: {} })).toThrow(replacement);
    });

  test("a bare connection shows the named form", () => {
    expect(() => app({ cache: redis() })).toThrow(
      "cache takes named entries: write cache: { default: redis() }.",
    );
  });

  test("a docker() source and a local provider, from an older release, are not entries", () => {
    const source = { kind: "provider-local-source", adapter: redis() };
    expect(() => app({ cache: { default: source } })).toThrow(
      "cache.default: docker() is removed.",
    );
    const local = { ...postgres(), integration: { integrationId: "local" } };
    expect(() => app({ providers: { default: local } })).toThrow(
      "providers.default: local providers are removed.",
    );
  });

  test("an adapter in the wrong key names its key", () => {
    expect(() => app({ cache: { default: s3() } })).toThrow(
      "cache.default is a bucket connection; bucket connections go in storage.",
    );
  });

  test("compatibility is still rejected", () => {
    expect(() => app({ compatibility: { legacyJobs: true } })).toThrow(
      'Unknown defineApp option "compatibility"',
    );
  });

  test("inspector: true equals { enabled: true }", () => {
    const short = app({ inspector: true }) as unknown as Record<string, unknown>;
    const long = app({ inspector: { enabled: true } }) as unknown as Record<string, unknown>;
    expect(short.inspector).toEqual(long.inspector);
  });
});
