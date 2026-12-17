import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const getTenant = defineFunction({
  input: s.object({ tenantId: s.string() }),
  output: s.object({ tenantId: s.string() }),
  handler: (input) => input,
});
