/**
 * Asserts canonical commerce graph projections from the compiler-owned precise
 * graph contract. These pure checks inspect metadata without opening providers
 * or evaluating executable runtime modules.
 */
import { expect } from "bun:test";
import type { ApplicationGraph } from "relkit/graph";

/**
 * Verifies application selection defaults and telemetry metadata.
 * @param graph - Complete accepted commerce graph.
 * @returns Completion when the declared app metadata is preserved.
 */
export function assertCommerceApplication(graph: ApplicationGraph): void {
  const application = graph.nodes.find((node) => node.kind === "app");
  expect(application).toMatchObject({
    id: "commerce-api",
    // `cache.default` serves channels; caches and buckets name their entry with `connection`.
    defaults: { cache: "default", job: "default", "agent-state": "default", realtime: "default" },
    deploymentRoles: [],
    telemetry: {
      exportSampling: { traceRate: 0.25, minimumLogLevel: "info" },
      exporters: {
        errors: { integrationId: "sentry", adapterId: "sentry" },
        traces: { integrationId: "otlp", adapterId: "otlp" },
      },
    },
  });
}

/**
 * Verifies the bindings and named secret contracts remain data only. The cache, realtime,
 * agent-state and job profile names are the ones commerce had before its entries replaced
 * profiles; both bucket files now share the entry `assets`, which was one bucket already. The
 * receipt email sends through the entry `email`.
 * @param graph - Complete accepted commerce graph.
 * @returns Completion when the binding names and variables agree.
 */
export function assertCommerceProviders(graph: ApplicationGraph): void {
  const providers = graph.nodes.filter((node) => node.kind === "provider");
  expect(
    Object.fromEntries(providers.map(({ id, providerSource }) => [id, providerSource.kind])),
  ).toEqual({
    "provider.agent-state.agents": "connected",
    "provider.bucket.assets": "connected",
    "provider.bucket.receipts": "connected",
    "provider.cache.requests": "connected",
    "provider.cache.timeline": "connected",
    "provider.email.email": "connected",
    "provider.job.default": "connected",
    "provider.push.default": "connected",
    "provider.realtime.default": "connected",
  });
  expect(providers.find(({ id }) => id === "provider.bucket.receipts")).toMatchObject({
    namedValues: expect.arrayContaining([
      expect.objectContaining({
        field: "bucketName",
        name: "RECEIPTS_S3_BUCKET",
        fallback: "S3_BUCKET",
      }),
    ]),
  });
  expect(providers.find(({ id }) => id === "provider.cache.requests")).toMatchObject({
    providerSource: { kind: "connected" },
    namedValues: [
      { field: "url", name: "REQUESTS_REDIS_URL", fallback: "REDIS_URL", sensitive: true },
    ],
  });
  expect(providers.find(({ id }) => id === "provider.job.default")).toMatchObject({
    adapter: { integrationId: "inngest", adapterId: "inngest" },
    namedValues: expect.arrayContaining([
      expect.objectContaining({ field: "baseUrl", name: "INNGEST_BASE_URL" }),
    ]),
  });
  // A `providers` entry other than `default` reads `<KEY>_<NAME>`, then `<NAME>`.
  expect(providers.find(({ id }) => id === "provider.email.email")).toMatchObject({
    namedValues: [
      {
        field: "apiKey",
        name: "EMAIL_RESEND_API_KEY",
        fallback: "RESEND_API_KEY",
        sensitive: true,
      },
    ],
  });
}

/**
 * Verifies dependency edges and the protected route rate-limit projection.
 * @param graph - Complete accepted commerce graph.
 * @returns Completion when target/profile mappings preserve canonical order.
 */
export function assertCommerceEdges(graph: ApplicationGraph): void {
  expect(
    graph.edges
      .filter(({ kind }) => kind === "uses-provider-profile")
      .map(({ from, to }) => [from, to]),
  ).toEqual([
    ["announcements.feed", "provider.realtime.default"],
    ["assets.objects", "provider.bucket.assets"],
    ["job.orders.cleanup", "provider.job.default"],
    ["job.orders.export-orders", "provider.job.default"],
    ["notifications.inbox", "provider.realtime.default"],
    ["orders.agent-workspace", "provider.bucket.assets"],
    ["orders.checkouts", "provider.cache.requests"],
    ["orders.order-deep", "provider.agent-state.agents"],
    ["orders.order-review", "provider.agent-state.agents"],
    ["orders.order-support", "provider.agent-state.agents"],
    ["orders.orderShipped", "provider.push.default"],
    ["orders.prices", "provider.cache.requests"],
    ["orders.rate-limits", "provider.cache.timeline"],
    ["orders.receipt", "provider.email.email"],
    ["orders.updates", "provider.realtime.default"],
    ["payments.idempotency", "provider.cache.requests"],
    ["payments.receipts", "provider.bucket.receipts"],
    ["receipts.objects", "provider.bucket.receipts"],
  ]);
  expect(graph.nodes.find((node) => node.id === "route.post.orders")).toMatchObject({
    config: {
      rateLimit: {
        key: { kind: "header", name: "x-customer-email" },
        limit: 20,
        storeId: "orders.rate-limits",
        windowMs: 60_000,
      },
    },
  });
}
