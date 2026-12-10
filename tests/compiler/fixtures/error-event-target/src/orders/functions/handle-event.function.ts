import { defineFunction } from "relkit";
import { s } from "relkit/schema";

const handleEvent = defineFunction({
  id: "orders.handle",
  input: s.object({ id: s.number() }),
  output: s.object({ ok: s.boolean() }),
  handler: async (input) => ({ ok: input.id > 0 }),
});

export default handleEvent;
