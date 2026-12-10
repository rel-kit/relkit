/** Triggers the selected durable task with a stable proof operation identity and returns its actual run ID. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
import task from "../tasks/double.task.js";

export default defineFunction({
  id: "probe.submit",
  input: s.object({ value: s.number() }),
  output: s.object({ runId: s.string() }),
  dependencies: { tasks: { probe: task } },
  handler: async (input, context) => {
    const run = await context.tasks.probe.trigger(input, { operationId: "production-proof" });
    return { runId: run.runId };
  },
});
