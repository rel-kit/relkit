/** Why `getPushIdentity` has no answer. */
import { defineError } from "../../functions/define-error.js";
import { s } from "../../schema/index.js";

export const pushEntryUnclear = defineError({
  id: "pushEntryUnclear",
  data: s.object({ adapter: s.string(), found: s.number() }),
  message: ({ adapter, found }) =>
    found === 0
      ? `No notification goes through a push entry of ${adapter} with that connection.`
      : `The application has ${found} push entries of ${adapter}. Name one with connection.`,
  http: { status: 409 },
});
