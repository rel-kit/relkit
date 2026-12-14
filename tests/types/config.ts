import * as appExports from "relkit";
import { type ApplicationConnectionsOf, defineApp, defineEnv, env } from "relkit/config";
import type { ConnectionName } from "relkit/contracts";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderBehavior,
  defineProviderCapability,
} from "relkit/provider";
import { inngest } from "@relkit/inngest";
import { postgres } from "@relkit/postgres";
import { redis } from "@relkit/redis";
import { s3 } from "@relkit/s3";

const nativeModel = defineProviderAdapter({
  integration: defineIntegrationReference("test-model"),
  capability: defineProviderCapability("model"),
  adapterId: "native-model",
  connectionContract: defineConnectionContract({}),
  connection: {},
  behavior: defineProviderBehavior({ defaultModel: "test-model" }),
});

defineApp({
  env: defineEnv({}),
  server: {
    port: 3000,
    maxBodyBytes: 1_048_576,
    apiDocs: { enabledInProduction: false },
  },
  inspector: { enabled: true, connection: { host: "127.0.0.1", port: 0 } },
});

defineApp({ env: defineEnv({}), inspector: { enabled: false } });
defineApp({
  env: defineEnv({}),
  // @ts-expect-error the standalone UI port is not application configuration
  inspector: { port: 3210 },
});

const namedUrl = env.secret("CACHE_URL");
const timelineUrl = env.secret("TIMELINE_CACHE_URL");
const namedUrlName: "CACHE_URL" = namedUrl.name;
void namedUrlName;

defineApp({ env: defineEnv({}), inspector: true });

const unified = defineApp({
  env: defineEnv({}),
  cache: {
    requests: redis({ url: namedUrl }),
    timeline: redis({ url: timelineUrl }),
  },
});
const cacheDefault: string | undefined = unified.defaults.cache;
void cacheDefault;

// One Redis entry serves caches, realtime and agent state; Postgres serves jobs and events.
const stores = defineApp({
  env: defineEnv({}),
  database: { default: postgres(), work: postgres() },
  cache: { default: redis(), live: redis() },
  storage: { assets: s3(), receipts: s3() },
  providers: { inngest: inngest(), gpt: nativeModel },
});
type StoreNames = ApplicationConnectionsOf<typeof stores>;
const cacheNames: StoreNames["cache"][] = ["default", "live"];
const channelNames: StoreNames["realtime"][] = ["default", "live"];
const stateNames: StoreNames["agent-state"][] = ["default", "live"];
const bucketNames: StoreNames["bucket"][] = ["assets", "receipts"];
const eventNames: StoreNames["event"][] = ["default", "work"];
const jobNames: StoreNames["job"][] = ["default", "work", "inngest"];
const modelNames: StoreNames["model"][] = ["gpt"];
// @ts-expect-error a bucket entry does not serve caches
const wrongCache: StoreNames["cache"] = "assets";
// @ts-expect-error a model does not run jobs
const wrongJob: StoreNames["job"] = "gpt";
void [cacheNames, channelNames, stateNames, bucketNames, eventNames, jobNames, modelNames];
void [wrongCache, wrongJob];
// Without names in the registry, as in a library, `connection` is any string.
const freeConnection: string extends ConnectionName<"bucket"> ? true : false = true;
void freeConnection;

defineApp({
  env: defineEnv({}),
  // @ts-expect-error cache takes named entries: cache: { default: redis() }
  cache: redis(),
});

s3({ signedUrlTtlSeconds: 900 });
// @ts-expect-error a wrong option of an entry function is a type error
redis({ urll: env.secret("REDIS_URL") });
// @ts-expect-error a wrong option of an entry function is a type error
postgres({ connectionString: "postgres://localhost/app" });

s3({
  credentials: {
    // @ts-expect-error S3 credentials require named secret binding values
    accessKeyId: env.string("S3_ACCESS_KEY_ID"),
    secretAccessKey: env.secret("S3_SECRET_ACCESS_KEY"),
  },
});

// Each removed key is a type error that names its replacement.
defineApp({
  env: defineEnv({}),
  // @ts-expect-error realtime is removed: channels use cache: { default: redis() }
  realtime: redis(),
});
defineApp({
  env: defineEnv({}),
  // @ts-expect-error bucket is removed: buckets use storage: { default: s3() }
  bucket: { assets: s3() },
});
defineApp({
  env: defineEnv({}),
  // @ts-expect-error jobs is removed: jobs use database: { default: postgres() }
  jobs: { default: inngest() },
});
defineApp({
  env: defineEnv({}),
  // @ts-expect-error event is removed: events use database: { default: postgres() }
  event: { default: postgres() },
});
defineApp({
  env: defineEnv({}),
  // @ts-expect-error agent-state is removed: agent state uses cache
  "agent-state": { default: redis() },
});
defineApp({
  env: defineEnv({}),
  // @ts-expect-error model is removed: models go in providers
  model: { default: nativeModel },
});
defineApp({
  env: defineEnv({}),
  cache: { requests: redis({ url: namedUrl }) },
  // @ts-expect-error defaults is removed: the entry default, or connection on the feature
  defaults: { cache: "requests" },
});
defineApp({
  env: defineEnv({}),
  // @ts-expect-error deployment is removed: no deploy targets are left; run relkit docker
  deployment: {},
});

defineApp({
  env: defineEnv({}),
  cache: { requests: redis({ url: namedUrl }) },
  // @ts-expect-error an unknown option is rejected beside a real provider
  caches: {},
});

defineApp({
  env: defineEnv({}),
  // @ts-expect-error plural capability keys were removed
  caches: { requests: redis({ url: namedUrl }) },
});

// @ts-expect-error named binding refs cannot declare handler-visible environment fields
defineEnv({ CACHE_URL: env.secret("CACHE_URL") });

const applicationEnv = defineEnv({ CACHE_URL: env.secret() });
// @ts-expect-error handler environment refs cannot satisfy binding-local connection fields
redis({ url: applicationEnv.CACHE_URL });

// @ts-expect-error PORT belongs to framework server configuration
defineEnv({ PORT: env.port() });

// @ts-expect-error source discovery is fixed by convention
defineApp({ env: defineEnv({}), source: ["lib/**/*.ts"] });

defineApp({
  env: defineEnv({}),
  server: {
    // @ts-expect-error server settings are closed
    host: "127.0.0.1",
  },
});

// @ts-expect-error defineConfig was removed instead of aliased
void appExports.defineConfig;
// @ts-expect-error ownership wrappers were removed
void appExports.external;
// @ts-expect-error ownership wrappers were removed
void appExports.managed;
// @ts-expect-error integration constructors are not forwarded by relkit
void appExports.redis;
// @ts-expect-error speculative source aliases do not exist
void appExports.connect;
// @ts-expect-error speculative source aliases do not exist
void appExports.connection;
// @ts-expect-error speculative source aliases do not exist
void appExports.provision;

// Each check rule takes one level; the earlier boolean of `unusedErrors` still type-checks.
defineApp({
  env: defineEnv({}),
  check: { deprecated: "error", idFormat: "warn", nameCollision: "off", unusedErrors: "warn" },
});
defineApp({ env: defineEnv({}), check: { unusedErrors: true, handleOutsideStartup: "error" } });
// @ts-expect-error a level is "off", "warn" or "error"
defineApp({ env: defineEnv({}), check: { deprecated: "loud" } });
// @ts-expect-error only unusedErrors keeps the earlier boolean
defineApp({ env: defineEnv({}), check: { dependencyUnused: true } });
// @ts-expect-error an unknown rule
defineApp({ env: defineEnv({}), check: { strict: "error" } });
