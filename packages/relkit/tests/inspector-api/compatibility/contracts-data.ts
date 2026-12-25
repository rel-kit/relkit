export const identity = { generationId: "generation-one", graphHash: "sha256:one" };
export const secret = "raw-inspector-secret";
let forbiddenReads = 0;

/**
 * Creates stored declaration source evidence for projection assertions.
 * @param file - Existing relative fixture source path.
 * @returns The unchanged first-line source location.
 */
const source = (file: string) => ({ file, line: 1, column: 1 });

/**
 * Adds private accessor traps without changing the stored public fixture fields.
 * @typeParam T - Original record shape retained for fixture consumers.
 * @param value - Fixture record whose forbidden properties must never be read.
 * @returns The same record with getter traps that count forbidden reads.
 */
export function poison<T extends Record<string, unknown>>(value: T): T {
  for (const key of ["handler", "providerFile"]) {
    Object.defineProperty(value, key, {
      configurable: true,
      enumerable: true,
      get() {
        forbiddenReads += 1;
        throw new Error(key + " was read");
      },
    });
  }
  return value;
}

export const graph = {
  contractVersion: 6,
  appId: "contract-fixture",
  nodes: [
    {
      kind: "env",
      id: "DATABASE_URL",
      source: source("src/env.ts"),
      sensitive: true,
      value: secret,
    },
    poison({
      kind: "function",
      id: "orders.create",
      domainId: "orders",
      exposure: "public",
      source: source("src/orders.ts"),
      input: { password: secret, orderId: { type: "string" } },
      output: { type: "object" },
    }),
    {
      kind: "trigger",
      id: "orders.create.http",
      source: source("src/routes.ts"),
      triggerType: "http",
      targetFunctionId: "orders.create",
      config: {
        method: "POST",
        path: "/orders",
        middleware: [{ id: "orders.auth", path: "/orders/*", order: 0, match: "always" }],
      },
    },
    {
      kind: "middleware",
      id: "orders.auth",
      source: source("src/middleware.ts"),
      path: "/orders/*",
      order: 0,
    },
    { kind: "job", id: "orders.job", source: source("src/jobs.ts") },
    {
      kind: "event",
      id: "orders.created",
      domainId: "orders",
      exposure: "public",
      source: source("src/events.ts"),
    },
    {
      kind: "error",
      id: "orders.invalid",
      domainId: "orders",
      exposure: "public",
      data: { type: "object" },
      retry: "never",
      source: source("src/orders/errors/invalid.error.ts"),
    },
    { kind: "bucket", id: "orders.bucket", source: source("src/buckets.ts") },
    { kind: "cache", id: "orders.cache", source: source("src/cache.ts") },
    { kind: "tool", id: "orders.tool", source: source("src/tools.ts") },
    {
      kind: "agent",
      id: "orders.agent",
      source: source("src/agents.ts"),
      modelSource: "native",
      instructions: "Answer order questions.",
    },
    {
      kind: "channel",
      id: "orders.updates",
      source: source("src/channels.ts"),
      client: { exposure: "protected" },
      events: { "status.changed": { type: "object" } },
      params: {
        type: "object",
        properties: { companyId: { type: "string" } },
        required: ["companyId"],
      },
      replay: { retentionMs: 300_000, maxEvents: 500 },
      presence: { kind: "count" },
    },
    {
      kind: "provider",
      id: "provider.buckets.default",
      source: source("relkit.config.ts"),
      capability: "buckets",
      profile: "default",
      adapter: "s3",
      ownership: "external",
    },
    {
      kind: "email",
      id: "orders.receipt",
      domainId: "orders",
      source: source("src/services/orders/emails/order-receipt.email.ts"),
      input: { type: "object", properties: { orderId: { type: "string" } } },
      examples: [
        { name: "paid", input: { orderId: "ord_1" } },
        { name: "refunded", input: { orderId: "ord_2" } },
      ],
      template: "src/templates/emails/order-receipt.tsx",
    },
    {
      kind: "pdf",
      id: "orders.invoice",
      domainId: "orders",
      source: source("src/services/orders/pdfs/invoice.pdf.ts"),
      input: { type: "object", properties: { orderId: { type: "string" } } },
      examples: [{ name: "paid", input: { orderId: "ord_1" } }],
      template: "src/templates/pdfs/invoice.tsx",
      size: "a4",
    },
    {
      kind: "notification",
      id: "orders.shipped",
      domainId: "orders",
      source: source("src/services/orders/notifications/shipped.notification.ts"),
      input: { type: "object", properties: { orderId: { type: "string" } } },
      channels: ["inbox", "push"],
      urgency: "active",
      broadcast: false,
    },
    {
      kind: "service",
      id: "orders",
      domainId: "orders",
      source: source("src/orders/service.ts"),
      title: "Orders",
      tags: ["orders"],
      functions: [{ name: "create", functionId: "orders.create" }],
      events: [{ name: "created", eventId: "orders.created" }],
    },
  ],
  edges: [
    { kind: "targets-function", from: "orders.create.http", to: "orders.create" },
    {
      kind: "uses-middleware",
      from: "orders.create.http",
      to: "orders.auth",
      order: 0,
      match: "always",
    },
    {
      kind: "exposes-function",
      from: "orders",
      to: "orders.create",
      member: "create",
      order: 0,
    },
    { kind: "declares-error", from: "orders.create", to: "orders.invalid" },
  ],
};

/** @returns The total private accessor reads detected by fixture traps. */
export function getForbiddenReads(): number {
  return forbiddenReads;
}
