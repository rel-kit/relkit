import { defineFunction } from "relkit";
import { s } from "relkit/schema";

export const handle = defineFunction({
  id: "handle",
  input: s.object({ id: s.number() }),
  output: s.object({ ok: s.boolean() }),
  handler: async (input) => ({ ok: input.id > 0 }),
});
