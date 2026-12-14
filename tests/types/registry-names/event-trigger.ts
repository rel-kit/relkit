/**
 * `context.trigger.event.id` against the stand-in registry: an event function that names its event
 * gets the stored ID the delivery carries (`orders.placed`), typed `string`, never the name.
 */
import { defineEventFunction } from "relkit/events";

defineEventFunction({
  id: "orders.on-placed-trigger",
  event: "orders.orderPlaced",
  handler: async (_input, context) => {
    const id: string = context.trigger.event.id;
    // @ts-expect-error The delivered ID is the stored ID, not the name.
    const name: "orders.orderPlaced" = context.trigger.event.id;
    void id;
    void name;
  },
});
