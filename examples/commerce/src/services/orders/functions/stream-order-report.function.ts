/** Supplies the report route with ten validated stream items, stopping when its invocation signal aborts. */
import { defineFunction, streamOf } from "relkit/functions";
import { z } from "zod";

// #region stream-output
const streamOrderReport = defineFunction({
  input: z.object({ reportId: z.string().min(1) }),
  output: streamOf(z.object({ completed: z.number().int(), total: z.number().int() })),
  handler: async function* (_input, context) {
    for (let completed = 1; completed <= 10; completed += 1) {
      // #endregion stream-output
      // if (completed > 1) {
      //   await Bun.sleep(1_000);
      // }
      // #region stream-output
      if (context.signal.aborted) return;
      yield { completed, total: completed };
    }
  },
});
// #endregion stream-output

export default streamOrderReport;
