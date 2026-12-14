/**
 * Writes an order and its `orders.created` event in the invocation's transaction.
 * `outbox(database).publish` stores the event and one delivery per consumer through
 * `database.query`, so consumers see the event only if the order commits, and never
 * see an event for an order that rolled back.
 */
import { sql } from "relkit/database";
import { outbox, type OutboxDatabase } from "@relkit/postgres";
import { created as orderCreated } from "../events/order-created.event.js";

/**
 * Places an order and publishes its event atomically.
 * @param database - `context.database` of a function, on the backend's Postgres entry.
 * @param order - Order to place.
 * @returns The published event envelope.
 */
export async function placeOrder(
  database: OutboxDatabase,
  order: { readonly orderId: string; readonly sku: string; readonly totalCents: number },
) {
  await database.query(
    sql`insert into orders (id, sku, total_cents) values (${order.orderId}, ${order.sku}, ${order.totalCents})`,
  );
  return outbox(database).publish(orderCreated, order, { key: order.orderId });
}
