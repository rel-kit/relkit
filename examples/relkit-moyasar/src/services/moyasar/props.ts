/** The values an importing application supplies to moyasar, read as `context.props`. */
import { z } from "zod";

export const props = z.object({
  /** The currency every payment is charged in. */
  currency: z.string().default("SAR"),
  /** Where Moyasar sends the customer back after a 3-D Secure check. */
  callbackUrl: z.string(),
});
