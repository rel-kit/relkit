/**
 * The handle reaches a list service's members by the word of each name, and caches, buckets, channels
 * and agents by service and name (design D13); their earlier keys by stored ID stay, typed the same.
 */
import { getRelkit } from "relkit/functions";

const relkit = getRelkit();

export const order = relkit.functions.orders.createOrder({ sku: "a" });
export const run = relkit.tasks.orders.exportOrders.trigger({ since: "2026-12-01" });
export const job = relkit.jobs.orders.exportOrders.trigger({ since: "2026-12-01" });

// @ts-expect-error the member-key path of a map service is not on a list service
void relkit.tasks.orders.export;

// @ts-expect-error the input is the function's own
void relkit.functions.orders.getOrder({ sku: "a" });

// @ts-expect-error the task's input is typed
void relkit.tasks.orders.exportOrders.trigger({ since: 1 });

// Caches and agents by service and name; an agent stored as `orders.order-support` is `orderSupport`.
export const price: Promise<number | undefined> = relkit.cache.orders.prices.get({ sku: "a" });
export const reply: Promise<{ answer: string }> = relkit.agents.orders.orderSupport({
  message: "hi",
});
// The earlier keys reach the same clients and are typed the same; editors show them as deprecated.
export const sameCache: typeof relkit.cache.orders.prices = relkit.cache["orders.prices"];
export const sameAgent: typeof relkit.agents.orders.orderSupport =
  relkit.agents["orders.order-support"];

// @ts-expect-error the nested path uses the name, not the stored ID's word
void relkit.agents.orders["order-support"];

// @ts-expect-error the cache's key is typed
void relkit.cache.orders.prices.get({ sku: 1 });
