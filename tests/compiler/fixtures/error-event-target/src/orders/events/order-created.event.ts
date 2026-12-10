import { defineEvent } from "relkit";
import { s } from "relkit/schema";

const orderCreated = defineEvent({
  id: "orders.created",
  version: 1,
  input: s.object({ id: s.string() }),
});

export default orderCreated;
