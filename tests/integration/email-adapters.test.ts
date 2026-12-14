/**
 * What the three email adapters share (task 5.5 of add-emails-and-pdfs): an entry under any key
 * reads the adapter's plain variable names, every variable has an option that takes an environment
 * binding, evaluating and compiling the configuration makes no network call and loads no
 * `./runtime` module, and no provider SDK is in the dependency tree of an adapter.
 */
import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { defineEnv, env } from "relkit/config";
import { defineEmail } from "relkit/emails";
import { storeEnvironmentError } from "relkit/engine";
import { s } from "relkit/schema";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import { defineApp } from "../../packages/relkit/src/app/define-app.ts";

const repository = resolve(import.meta.dir, "../..");
const ADAPTERS = ["resend", "usesend", "ses"] as const;
type AdapterName = (typeof ADAPTERS)[number];

/** Each runtime entry, recorded when anything imports it. */
const loadedRuntimes: string[] = [];
for (const name of ADAPTERS)
  for (const path of [`@relkit/${name}/runtime`, packagePath(name, "src/runtime/index.ts")])
    mock.module(path, () => {
      loadedRuntimes.push(name);
      return {};
    });

const { resend } = await import("../../integrations/packages/resend/src/index.ts");
const { usesend } = await import("../../integrations/packages/usesend/src/index.ts");
const { ses } = await import("../../integrations/packages/ses/src/index.ts");

function packagePath(name: AdapterName, path = ""): string {
  return join(repository, "integrations/packages", name, path);
}

const realFetch = globalThis.fetch;
let requests: string[] = [];
beforeEach(() => {
  requests = [];
  globalThis.fetch = ((input: string | URL | Request) => {
    requests.push(String(input instanceof Request ? input.url : input));
    return Promise.reject(new Error("no network in this test"));
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** An email that sends through `providers.news`. */
const newsletter = defineEmail({
  id: "news.digest",
  input: s.object({ name: s.string() }),
  subject: "Digest",
  from: "news@example.com",
  connection: "news",
} as never);

/** Compiles an application whose one email entry is `news`, and runs the startup check. */
function startupCheck(adapter: unknown, values: Record<string, string> = {}) {
  const application = Reflect.apply(defineApp, undefined, [
    { id: "adapters", env: defineEnv({}), providers: { news: adapter } },
  ]);
  const { graph } = normalizeCompilation({ descriptors: [application, newsletter] });
  return storeEnvironmentError({
    graph: graph!,
    application,
    values,
    databaseServices: [],
    development: false,
  });
}

test("an entry under news reads its prefixed names, then the plain names", () => {
  expect(startupCheck(resend())?.message).toBe(
    "  providers.news  needs NEWS_RESEND_API_KEY or RESEND_API_KEY",
  );
  expect(startupCheck(usesend())?.message).toBe(
    "  providers.news  needs NEWS_USESEND_API_KEY or USESEND_API_KEY",
  );
  const error = startupCheck(ses());
  expect(error?.code).toBe("RELKIT_PROVIDER_ENV_MISSING");
  expect(error?.message).toBe(
    "  providers.news  needs NEWS_SES_ACCESS_KEY_ID or SES_ACCESS_KEY_ID, NEWS_SES_REGION or SES_REGION, NEWS_SES_SECRET_ACCESS_KEY or SES_SECRET_ACCESS_KEY",
  );
  expect(startupCheck(resend(), { RESEND_API_KEY: "re_plain" })).toBeUndefined();
  // The startup check reads names only: no provider call, no instance metadata address.
  expect(requests).toEqual([]);
});

test("every variable an adapter reads has an option that takes an environment binding", () => {
  const cases = [
    {
      variables: Object.keys(readVariables("resend")),
      adapter: resend({ apiKey: env.secret("NEWS_RESEND_API_KEY") }),
      values: { NEWS_RESEND_API_KEY: "re_news" },
    },
    {
      variables: Object.keys(readVariables("usesend")),
      adapter: usesend({
        apiKey: env.secret("NEWS_USESEND_API_KEY"),
        url: env.url("NEWS_USESEND_URL"),
      }),
      values: { NEWS_USESEND_API_KEY: "us_news", NEWS_USESEND_URL: "https://mail.example.com" },
    },
    {
      variables: Object.keys(readVariables("ses")),
      adapter: ses({
        region: env.string("NEWS_SES_REGION"),
        credentials: {
          accessKeyId: env.secret("NEWS_SES_ACCESS_KEY_ID"),
          secretAccessKey: env.secret("NEWS_SES_SECRET_ACCESS_KEY"),
        },
      }),
      values: {
        NEWS_SES_REGION: "eu-west-1",
        NEWS_SES_ACCESS_KEY_ID: "AKID",
        NEWS_SES_SECRET_ACCESS_KEY: "secret",
      },
    },
  ];
  for (const { variables, adapter, values } of cases) {
    const connection = adapter.connection as Record<string, { name?: string }>;
    // Each variable of the adapter is an option here, bound to a variable of the entry's own.
    for (const variable of variables)
      expect(connection[variable]?.name, variable).toStartWith("NEWS_");
    // With the entry's own variables set and none of the plain ones, the entry can start.
    expect(startupCheck(adapter, values)).toBeUndefined();
  }
});

test("evaluating and compiling the configuration loads no runtime module and calls nothing", () => {
  startupCheck(resend({ from: "Acme <hello@acme.dev>" }));
  startupCheck(usesend({ url: "https://mail.example.com" }));
  startupCheck(ses({ region: "eu-west-1", configurationSet: "news" }));
  expect(loadedRuntimes).toEqual([]);
  expect(requests).toEqual([]);
});

test("each adapter depends on relkit alone, and no provider SDK is in the tree", () => {
  const sdk = /^(resend|usesend-js|@usesend\/|aws-sdk|@aws-sdk\/|@smithy\/|@aws-crypto\/)/;
  for (const name of ADAPTERS) {
    const manifest = JSON.parse(readFileSync(packagePath(name, "package.json"), "utf8")) as {
      dependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
      optionalDependencies?: Record<string, string>;
    };
    expect(Object.keys(manifest.dependencies ?? {}), name).toEqual(["relkit"]);
    expect(manifest.peerDependencies ?? {}, name).toEqual({});
    expect(manifest.optionalDependencies ?? {}, name).toEqual({});
  }
  // What a project that installs one adapter gets: relkit and everything it depends on.
  const tree = dependencyTree(join(repository, "packages/relkit"));
  expect([...tree].filter((name) => sdk.test(name))).toEqual([]);
  expect(tree.size).toBeGreaterThan(0);
});

/** The adapter's exported variable map, read from its source so no runtime module loads. */
function readVariables(name: AdapterName): Record<string, unknown> {
  const source = readFileSync(packagePath(name, `src/${name}.ts`), "utf8");
  const block = source.match(/Variables = \{([\s\S]*?)\} as const;/)?.[1] ?? "";
  return Object.fromEntries([...block.matchAll(/^\s*(\w+): \{/gm)].map((match) => [match[1], 1]));
}

/** The names of every installed package `root` depends on, transitively, peers included. */
function dependencyTree(root: string): Set<string> {
  const seen = new Set<string>();
  const visit = (directory: string) => {
    const manifest = JSON.parse(readFileSync(join(directory, "package.json"), "utf8")) as Record<
      string,
      Record<string, string> | undefined
    >;
    const names = Object.keys({
      ...manifest.dependencies,
      ...manifest.optionalDependencies,
      ...manifest.peerDependencies,
    });
    for (const name of names) {
      if (seen.has(name)) continue;
      seen.add(name);
      const found = locate(directory, name);
      if (found !== undefined) visit(found);
    }
  };
  visit(root);
  return seen;
}

/** Finds `name` the way Node resolves a package: in each `node_modules` up from `from`. */
function locate(from: string, name: string): string | undefined {
  for (let directory = from; ; directory = dirname(directory)) {
    const candidate = join(directory, "node_modules", name);
    try {
      readFileSync(join(candidate, "package.json"));
      return candidate;
    } catch {
      if (dirname(directory) === directory) return undefined;
    }
  }
}
