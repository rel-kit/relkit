import { defineTask } from "relkit/tasks";
import { s } from "relkit/schema";

export const countGreetings = defineTask({
  version: "1",
  input: s.object({}),
  output: s.object({ counted: s.number() }),
  handler: async () => ({ counted: 0 }),
});
