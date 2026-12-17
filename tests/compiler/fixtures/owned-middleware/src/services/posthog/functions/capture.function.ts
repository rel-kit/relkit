import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

/** Internal: `posthog` does not list it, so only its own service's members reach it. */
export const capture = defineFunction({
  input: s.object({ path: s.string() }),
  output: s.object({ captured: s.boolean() }),
  handler: () => ({ captured: true }),
});
