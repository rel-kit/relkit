/** A hook with a default: the importing application may leave it out. */
import { exportService } from "relkit/services";
import { z } from "zod";

// #region hook
export const receiptNote = exportService.hook({
  description: "Returns the note printed on a receipt.",
  input: z.object({ orderId: z.string() }),
  output: z.string(),
  default: () => "Thank you",
});
// #endregion hook
