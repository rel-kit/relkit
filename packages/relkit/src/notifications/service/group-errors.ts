/** Why `addToGroup` and `removeFromGroup` refuse a change. */
import { defineError } from "../../functions/define-error.js";
import { s } from "../../schema/index.js";

export const groupNotAccepted = defineError({
  id: "groupNotAccepted",
  data: s.object({ problem: s.string() }),
  message: ({ problem }) => `Nothing was stored: ${problem}.`,
  http: { status: 422 },
});
