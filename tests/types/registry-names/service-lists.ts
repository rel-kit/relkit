/** A list service names its members with strings typed by `Relkit.Names`, and imports none of them. */
import type { TaskDescriptorAny } from "relkit/jobs";
import { defineService } from "relkit/services";

export const orders = defineService({
  functions: ["orders.createOrder", "orders.getOrder"],
  tasks: ["orders.exportOrders"],
  jobs: ["orders.exportOrders"],
});

// The service exposes no members of its own.
// @ts-expect-error a list service has no member keys
void orders.createOrder;

defineService({
  // @ts-expect-error not a function name in the registry
  functions: ["orders.createOrdr"],
});

defineService({
  // @ts-expect-error a task name is not a function name
  functions: ["orders.exportOrders"],
});

declare const exportOrders: TaskDescriptorAny;

// A map alone is valid; mixed with a list it is not.
defineService({ tasks: { exportOrders } });
// @ts-expect-error one call uses lists or maps, not both
defineService({ functions: ["orders.createOrder"], tasks: { exportOrders } });
