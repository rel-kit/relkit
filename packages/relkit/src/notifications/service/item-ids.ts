/** The IDs of inbox rows as a caller passes them. */
import { s } from "../../schema/index.js";

/** At most this many rows change in one call. */
const MAX_IDS = 500;

/** One to 500 IDs. A malformed one is refused here, where every database would answer differently. */
export const itemIds = s
  .array(s.string().uuid())
  .refine((ids) => ids.length > 0 && ids.length <= MAX_IDS, `Expected 1 to ${MAX_IDS} IDs`);

/** What a call that changes rows answers. */
export const changedCount = s.object({ changed: s.number().int().nonnegative() });
