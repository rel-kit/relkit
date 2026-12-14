import { defineFunction, streamOf } from "relkit/functions";
import { s } from "relkit/schema";

export const streamReport = defineFunction({
  input: s.object({}),
  output: streamOf(s.object({ completed: s.number() })),
  handler: async function* () {
    yield { completed: 1 };
  },
});
