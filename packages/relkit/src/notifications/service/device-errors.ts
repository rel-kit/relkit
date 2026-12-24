/** Why `registerDevice` refuses a device. */
import { defineError } from "../../functions/define-error.js";
import { s } from "../../schema/index.js";

export const deviceNotAccepted = defineError({
  id: "deviceNotAccepted",
  data: s.object({ adapter: s.string(), kind: s.string() }),
  message: ({ adapter, kind }) =>
    `The application has no push entry of ${adapter} that takes an address of the kind ${kind}.`,
  http: { status: 409 },
});
