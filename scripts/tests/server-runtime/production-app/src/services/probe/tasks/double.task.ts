/** Defines the immutable retryable task whose doubled output proves selected production worker execution. */
import { defineTask } from "relkit/tasks";
import { s } from "relkit/schema";

export default defineTask({
  id: "probe.double",
  version: "1",
  execution: "retryable",
  input: s.object({ value: s.number() }),
  output: s.object({ doubled: s.number() }),
  handler: async ({ value }) => ({ doubled: value * 2 }),
});
