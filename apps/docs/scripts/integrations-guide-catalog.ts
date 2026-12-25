/** Integrations: the catalog, one page per package under `integrations/packages`, and authoring. */
import type { ApiPackage } from "./documentation-catalog.js";
import { group, relation } from "./guide-catalog-helpers.js";

export const integrationsGuideGroup = group("docs/integrations", "Integrations", [
  "index",
  "redis",
  "s3",
  "postgres",
  "mysql",
  "mongodb",
  "langchain",
  "ai-sdk",
  "inngest",
  "trigger",
  "sentry",
  "otlp",
  "resend",
  "usesend",
  "ses",
  "fcm",
  "onesignal",
  "author-a-provider",
  "author-an-agent-adapter",
  "author-an-email-adapter",
  "author-a-push-adapter",
]);

const packages = [
  "integrations/redis",
  "integrations/s3",
  "integrations/postgres",
  "integrations/mysql",
  "integrations/mongodb",
  "integrations/langchain",
  "integrations/ai-sdk",
  "integrations/inngest",
  "integrations/trigger",
  "integrations/sentry",
  "integrations/otlp",
  "integrations/resend",
  "integrations/usesend",
  "integrations/ses",
  "integrations/fcm",
  "integrations/onesignal",
] satisfies readonly ApiPackage[];

const page = (name: string, api: readonly ApiPackage[], examples: readonly string[]) =>
  relation(`docs/integrations/${name}`, api, examples);
const agentExamples = [
  "templates/default/v1/agent/src/services/hello/agents/assistant.agent.ts",
  "templates/default/v1/agent/src/services/hello/tools/lookup.tool.ts",
];
const pushExamples = (name: "fcm" | "onesignal") =>
  [
    "relkit.config.ts",
    "src/services/orders/notifications/order-shipped.notification.ts",
    "src/services/orders/notifications/new-offer.notification.ts",
    "src/services/orders/functions/announce-offer.function.ts",
  ].map((file) => `apps/docs/examples/push-${name}/${file}`);
const browserExamples = (...files: readonly string[]) =>
  files.map((file) => `apps/docs/examples/notifications-browser/src/${file}.ts`);
const jobsEvidence = "tests/jobs/compatibility/evidence/capability-matrix.json";

export const integrationsGuideRelations = [
  page("index", packages, ["apps/docs/examples/landing/catalog.ts"]),
  page(
    "redis",
    ["integrations/redis", "cache", "realtime"],
    ["apps/docs/examples/setup/caching.ts", "examples/commerce/relkit.config.ts"],
  ),
  page(
    "s3",
    ["integrations/s3", "buckets"],
    ["apps/docs/examples/setup/storage.ts", "apps/docs/examples/setup/connected.ts"],
  ),
  page(
    "postgres",
    ["jobs", "database", "integrations/postgres"],
    [
      "apps/docs/examples/postgres/config.ts",
      "apps/docs/examples/postgres/place-order.ts",
      "integrations/packages/postgres/tests/jobs-conformance.test.ts",
    ],
  ),
  page(
    "mysql",
    ["database", "config", "integrations/mysql"],
    ["apps/docs/examples/setup/mysql.ts"],
  ),
  page(
    "mongodb",
    ["database", "config", "integrations/mongodb"],
    ["apps/docs/examples/setup/mongodb.ts"],
  ),
  page("langchain", ["agents", "agent-adapters", "integrations/langchain"], agentExamples),
  page("ai-sdk", ["agents", "agent-adapters", "integrations/ai-sdk"], agentExamples),
  page(
    "inngest",
    ["jobs", "integrations/inngest"],
    ["apps/docs/examples/jobs/providers/inngest-config.ts", jobsEvidence],
  ),
  page(
    "trigger",
    ["jobs", "integrations/trigger"],
    ["apps/docs/examples/jobs/providers/trigger-config.ts", jobsEvidence],
  ),
  page("sentry", ["integrations/sentry", "config"], ["examples/commerce/relkit.config.ts"]),
  page("otlp", ["integrations/otlp", "config"], ["examples/commerce/relkit.config.ts"]),
  page(
    "author-a-provider",
    ["provider", "testing", "providers-local", "cli-api"],
    [
      "apps/docs/examples/public-api/provider.ts",
      "apps/docs/examples/public-api/local.ts",
      "templates/provider-starter/tests/conformance.test.ts",
      "packages/testing/tests/conformance/local-storage.test.ts",
    ],
  ),
  page(
    "author-an-agent-adapter",
    ["agent-adapters", "testing"],
    ["packages/testing/src/agents-conformance.ts"],
  ),
  page("resend", ["integrations/resend", "emails"], ["apps/docs/examples/emails/config.ts"]),
  page("usesend", ["integrations/usesend", "emails"], ["apps/docs/examples/emails/usesend.ts"]),
  page("ses", ["integrations/ses", "emails"], ["apps/docs/examples/emails/ses.ts"]),
  page(
    "author-an-email-adapter",
    ["emails", "testing"],
    [
      "templates/email-provider-starter/src/index.ts",
      "templates/email-provider-starter/tests/conformance.test.ts",
      "integrations/packages/resend/src/resend.ts",
      "packages/testing/src/emails-conformance.ts",
    ],
  ),
  page(
    "fcm",
    ["integrations/fcm", "notifications"],
    [
      ...pushExamples("fcm"),
      ...browserExamples("firebase-config", "firebase-messaging-sw", "push"),
    ],
  ),
  page(
    "onesignal",
    ["integrations/onesignal", "notifications"],
    [...pushExamples("onesignal"), ...browserExamples("push-onesignal")],
  ),
  page(
    "author-a-push-adapter",
    ["notifications", "testing", "provider"],
    [
      "templates/push-provider-starter/src/index.ts",
      "templates/push-provider-starter/src/runtime.ts",
      "templates/push-provider-starter/tests/conformance.test.ts",
      "packages/testing/src/push-conformance.ts",
    ],
  ),
] as const;
