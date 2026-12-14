/**
 * The two forms of `providers` (design D24): entries grouped by `ai`, `jobs` and `email`, and the
 * earlier flat map. Both give the same profiles, keyed by the entry's own key, and the same
 * selection; a wrong category, an unknown category and both forms in one object fail with
 * `RELKIT_PROVIDER_CATEGORY`.
 */
import { describe, expect, test } from "bun:test";
import { defineApp, defineEnv } from "relkit/config";
import { sqlite } from "relkit/database";
// The integrations are read from their own packages, which declare `relkit`.
import { inngest } from "../../integrations/packages/inngest/src/index.ts";
import { postgres } from "../../integrations/packages/postgres/src/index.ts";
import { redis } from "../../integrations/packages/redis/src/index.ts";
import { resend } from "../../integrations/packages/resend/src/index.ts";
import { s3 } from "../../integrations/packages/s3/src/index.ts";
import { usesend } from "../../integrations/packages/usesend/src/index.ts";
import { langchainModel } from "@relkit/langchain";

type Application = Record<string, { readonly profiles: Record<string, unknown> }> & {
  readonly defaults: Record<string, string>;
  readonly entries: Record<string, Record<string, readonly string[]>>;
};

const app = (options: Record<string, unknown>) =>
  Reflect.apply(defineApp, undefined, [{ env: defineEnv({}), ...options }]) as Application;

const names = (application: Application, capability: string) =>
  Object.keys(application[capability]?.profiles ?? {});

const connection = (application: Application, capability: string, key: string) =>
  (application[capability]!.profiles[key] as { readonly adapter: { readonly connection: object } })
    .adapter.connection as Record<string, { readonly name?: string; readonly fallback?: string }>;

// Commerce's stores, as `examples/commerce/relkit.config.ts` declares them.
const commerceStores = () => ({
  id: "commerce-api",
  database: { default: sqlite() },
  storage: { assets: s3(), receipts: s3({ signedUrlTtlSeconds: 300 }) },
  cache: { requests: redis(), timeline: redis(), default: redis(), agents: redis() },
});

describe("providers grouped by category", () => {
  test("three categories: each entry is known by its key within its category", () => {
    const application = app({
      providers: {
        ai: { smart: langchainModel({ model: "openai:gpt-5" }) },
        jobs: { inngest: inngest() },
        email: { transactional: resend(), marketing: usesend() },
      },
    });
    expect(names(application, "model")).toEqual(["smart"]);
    expect(names(application, "job")).toEqual(["inngest"]);
    expect(names(application, "email").sort()).toEqual(["marketing", "transactional"]);
    expect(Object.keys(application.entries).sort()).toEqual([
      "providers.ai",
      "providers.email",
      "providers.jobs",
    ]);
    expect(application.defaults).toMatchObject({ model: "smart", job: "inngest" });
    expect(application.defaults.email).toBeUndefined();
  });

  test("the prefix is the entry's key, never the category", () => {
    const application = app({
      providers: { email: { default: resend(), marketing: usesend() } },
    });
    expect(connection(application, "email", "default").apiKey).toMatchObject({
      name: "RESEND_API_KEY",
    });
    expect(connection(application, "email", "marketing").apiKey).toMatchObject({
      name: "MARKETING_USESEND_API_KEY",
      fallback: "USESEND_API_KEY",
    });
    expect(application.defaults.email).toBe("default");
  });

  test("two categories may hold one key", () => {
    const application = app({
      providers: {
        ai: { default: langchainModel({ model: "openai:gpt-5" }) },
        email: { default: resend() },
      },
    });
    expect(application.defaults).toMatchObject({ model: "default", email: "default" });
    expect(application.entries["providers.ai"]!.default).toEqual(["model"]);
    expect(application.entries["providers.email"]!.default).toEqual(["email"]);
  });

  test("an adapter in the wrong category fails and names its category", () => {
    expect(() => app({ providers: { email: { main: inngest() } } })).toThrow(
      /^RELKIT_PROVIDER_CATEGORY: providers\.email\.main serves job; it goes in providers\.jobs\./,
    );
  });

  test("a key that is not a category fails", () => {
    expect(() => app({ providers: { mail: { main: resend() } } })).toThrow(
      /^RELKIT_PROVIDER_CATEGORY: providers\.mail is not a category/,
    );
  });

  test("the two forms in one object fail and name both keys", () => {
    expect(() => app({ providers: { default: inngest(), email: { main: resend() } } })).toThrow(
      /^RELKIT_PROVIDER_CATEGORY: providers mixes two forms: default is an entry and email is a category/,
    );
  });

  test("a job service in jobs still may not share a key with a Postgres entry", () => {
    expect(() =>
      app({ database: { default: postgres() }, providers: { jobs: { default: inngest() } } }),
    ).toThrow(/RELKIT_APP_ENTRY_NAME_CONFLICT: database\.default and providers\.default/);
  });
});

describe("the earlier flat map", () => {
  test("a key whose value is an adapter is a flat entry, whatever the key", () => {
    const application = app({ providers: { default: inngest(), email: resend() } });
    expect(application.entries.providers).toEqual({ default: ["job"], email: ["email"] });
    expect(names(application, "job")).toEqual(["default"]);
    expect(names(application, "email")).toEqual(["email"]);
  });

  test("commerce's flat map normalizes to the same profiles and selection as before", () => {
    const flat = app({ ...commerceStores(), providers: { default: inngest(), email: resend() } });
    // The defaults commerce's generated graph records; its buckets name their entries.
    expect(flat.defaults).toEqual({
      "agent-state": "default",
      cache: "default",
      database: "default",
      email: "email",
      job: "default",
      realtime: "default",
    });
    expect(names(flat, "job")).toEqual(["default"]);
    expect(names(flat, "email")).toEqual(["email"]);
    expect(connection(flat, "email", "email").apiKey).toMatchObject({
      name: "EMAIL_RESEND_API_KEY",
      fallback: "RESEND_API_KEY",
    });
  });

  test("commerce in the category form with its keys kept resolves to the same entries", () => {
    const flat = app({ ...commerceStores(), providers: { default: inngest(), email: resend() } });
    const grouped = app({
      ...commerceStores(),
      providers: { jobs: { default: inngest() }, email: { email: resend() } },
    });
    const { entries: flatEntries, ...flatRest } = flat;
    const { entries: groupedEntries, ...groupedRest } = grouped;
    // The record keeps the form; the entries are the same.
    expect(flatEntries.providers).toEqual({ default: ["job"], email: ["email"] });
    expect(groupedEntries["providers.jobs"]).toEqual({ default: ["job"] });
    expect(groupedEntries["providers.email"]).toEqual({ email: ["email"] });
    expect(groupedRest).toEqual(flatRest);
  });
});
