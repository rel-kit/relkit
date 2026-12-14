import { defineCache } from "relkit/cache";
import { s } from "relkit/schema";

export const greetings = defineCache({
  key: s.object({ name: s.string() }),
  value: s.object({ count: s.number() }),
});
