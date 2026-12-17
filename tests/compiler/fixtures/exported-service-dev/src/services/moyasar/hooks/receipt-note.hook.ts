/** A hook with a default and no dev implementation. */
import { exportService } from "relkit/services";
import { s } from "relkit/schema";

export const receiptNote = exportService.hook({
  description: "Returns the note printed on a receipt.",
  input: s.object({ orderId: s.string() }),
  output: s.string(),
  default: () => "Thank you",
});
