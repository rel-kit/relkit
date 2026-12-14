/**
 * Stored IDs in a service written in the name form, and in a service with member maps, which keeps
 * today's IDs (design D1; "An `id` is one word" and "The earlier service form keeps its IDs").
 */
import { describe, expect, test } from "bun:test";
import { NORMALIZE_CODES, normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import type { ExtractedDescriptor } from "../../packages/cli/src/compiler/discovery/extract.ts";
import { file, idsOf, service } from "./name-form-harness.ts";

const root = "src/services/orders";
const idless = [
  file("function", `${root}/functions/create-order.function.ts`, "createOrder"),
  file("cache", `${root}/cache/prices.cache.ts`, "prices"),
  file("event", `${root}/events/order-created.event.ts`, "orderCreated"),
  file("bucket", `${root}/buckets/invoices.bucket.ts`, "invoices"),
  file("channel", `${root}/channels/updates.channel.ts`, "updates"),
  file("task", `${root}/tasks/export-orders.task.ts`, "exportOrders"),
  file("error", `${root}/errors/order-not-found.error.ts`, "orderNotFound"),
];

describe("a service in the name form", () => {
  test("stores <service>.<word> for every kind without an id", () => {
    const { ids, identity } = idsOf([service(false, []), ...idless]);
    expect(identity).toEqual([]);
    expect(Object.values(ids).sort()).toEqual([
      "orders",
      "orders.createOrder",
      "orders.exportOrders",
      "orders.invoices",
      "orders.orderCreated",
      "orders.orderNotFound",
      "orders.prices",
      "orders.updates",
    ]);
  });

  test("reads a one-word id as the word and keeps a dotted id", () => {
    const word = file("cache", `${root}/cache/rate-limits.cache.ts`, "rateLimits", "rateLimits");
    const dotted = file("cache", `${root}/cache/old.cache.ts`, "old", "orders.rate-limits");
    const { ids, identity } = idsOf([service(false, []), word, dotted]);
    expect(identity).toEqual([]);
    expect(ids[`${root}/cache/rate-limits.cache.ts`]).toBe("orders.rateLimits");
    expect(ids[`${root}/cache/old.cache.ts`]).toBe("orders.rate-limits");
  });

  test("rewrites a reference to a one-word id by its descriptor", () => {
    const word = file("cache", `${root}/cache/prices.cache.ts`, "prices", "prices");
    const user = file("function", `${root}/functions/quote.function.ts`, "quote");
    (user.descriptor as unknown as { metadata: Record<string, unknown> }).metadata.cache =
      word.descriptor;
    const { descriptors } = idsOf([service(false, []), word, user]);
    const quote = descriptors.find(({ source }) => source.file.endsWith("quote.function.ts"));
    expect((quote?.value as { cache: { id: string } }).cache.id).toBe("orders.prices");
  });
});

describe("a service with member maps keeps today's IDs", () => {
  test("its source decides, since the evaluated service spreads its members onto itself", () => {
    const createOrder = file(
      "function",
      `${root}/functions/create-order.function.ts`,
      "createOrder",
    );
    const orders = service(true, [createOrder]);
    const spread = {
      ...orders,
      descriptor: { ...orders.descriptor, metadata: { createOrder: createOrder.descriptor } },
    };
    const review = file("cache", `${root}/cache/review.cache.ts`, "review", "review");
    const { ids } = idsOf([spread as never, createOrder, review]);
    expect(ids[`${root}/functions/create-order.function.ts`]).toBe("orders.create-order");
    expect(ids[`${root}/cache/review.cache.ts`]).toBe("review");
  });

  test("a function without an id is named by its member key", () => {
    const createOrder = file(
      "function",
      `${root}/functions/create-order.function.ts`,
      "createOrder",
    );
    const { ids } = idsOf([service(true, [createOrder]), createOrder]);
    expect(ids[`${root}/functions/create-order.function.ts`]).toBe("orders.create-order");
  });

  test("a one-word id is kept as written", () => {
    const review = file("cache", `${root}/cache/review.cache.ts`, "review", "review");
    const createOrder = file(
      "function",
      `${root}/functions/create-order.function.ts`,
      "createOrder",
    );
    const { ids } = idsOf([service(true, [createOrder]), createOrder, review]);
    expect(ids[`${root}/cache/review.cache.ts`]).toBe("review");
  });

  test("a cache without an id needs one", () => {
    const createOrder = file(
      "function",
      `${root}/functions/create-order.function.ts`,
      "createOrder",
    );
    const prices = file("cache", `${root}/cache/prices.cache.ts`, "prices");
    const { identity } = idsOf([service(true, [createOrder]), createOrder, prices]);
    expect(identity.map(({ code, file }) => [code, file])).toEqual([
      [NORMALIZE_CODES.identityAmbiguous, `${root}/cache/prices.cache.ts`],
    ]);
  });
});

describe("RELKIT_ID_FORMAT", () => {
  const formats = (extracted: readonly ExtractedDescriptor[]) =>
    normalizeCompilation({ extracted, projectRoot: "/workspace/app" }).diagnostics.filter(
      ({ code }) => code === "RELKIT_ID_FORMAT",
    );

  test("a dotted ID in a service with member maps is not reported", () => {
    const createOrder = file(
      "function",
      `${root}/functions/create-order.function.ts`,
      "createOrder",
    );
    const old = file(
      "cache",
      `${root}/cache/rate-limits.cache.ts`,
      "rateLimits",
      "orders.rate-limits",
    );
    expect(formats([service(true, [createOrder]), createOrder, old])).toEqual([]);
  });

  test("a word is not reported", () => {
    const word = file("cache", `${root}/cache/rate-limits.cache.ts`, "rateLimits", "rateLimits");
    expect(formats([service(false, []), word])).toEqual([]);
  });

  test("a dotted ID the word keeps says to write the word or drop it", () => {
    const updates = file(
      "channel",
      `${root}/channels/updates.channel.ts`,
      "updates",
      "orders.updates",
    );
    const [finding] = formats([service(false, []), updates]);
    expect(finding?.severity).toBe("warning");
    expect(finding?.message).toContain("gives the same stored ID, orders.updates");
    expect(finding?.suggestion).toContain('drop the id or write id: "updates"');
  });

  test("a dotted ID the word would change names what is keyed by it", () => {
    const old = file(
      "cache",
      `${root}/cache/rate-limits.cache.ts`,
      "rateLimits",
      "orders.rate-limits",
    );
    const [finding] = formats([service(false, []), old]);
    expect(finding?.message).toContain('id: "rateLimits" stores orders.rateLimits');
    expect(finding?.message).toContain("its entries are keyed by orders.rate-limits");
    expect(finding?.suggestion).toContain("relkit migrate --accept-identity-change");
  });

  test("a function's dotted ID moves with relkit migrate", () => {
    const create = file(
      "function",
      `${root}/functions/create-order.function.ts`,
      "createOrder",
      "orders.create-order",
    );
    const [finding] = formats([service(false, []), create]);
    expect(finding?.message).toContain("nothing durable is keyed by the ID");
  });

  test("an event function's dotted ID names its stored deliveries", () => {
    const placed = file(
      "function",
      `${root}/functions/order-placed.function.ts`,
      "orderPlaced",
      "orders.order-placed",
    );
    const metadata = (placed.descriptor as unknown as { metadata: Record<string, unknown> })
      .metadata;
    metadata.invocationMode = "event-only";
    const [finding] = formats([service(false, []), placed]);
    expect(finding?.message).toContain("its stored deliveries are keyed by orders.order-placed");
    expect(finding?.suggestion).toContain("relkit migrate --accept-identity-change");
  });
});
