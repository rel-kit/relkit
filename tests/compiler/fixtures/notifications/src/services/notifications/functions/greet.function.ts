import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const greet = defineFunction({
  input: s.object({ name: s.string() }),
  output: s.object({ greeted: s.boolean() }),
  dependencies: { notifications: ["notifications.welcome"] },
  handler: async () => ({ greeted: true }),
});
