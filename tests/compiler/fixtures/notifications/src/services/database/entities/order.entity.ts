import { defineEntity } from "relkit/database";

export const Order = defineEntity("Order", (t) => ({ id: t.id(), carrier: t.string() }));
