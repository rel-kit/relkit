/** The values an importing application supplies to moyasar, read as `context.props`. */
import { z } from "zod";

// #region props
export const props = z.object({
  currency: z.string().default("SAR"),
  sandbox: z.boolean(),
});
// #endregion props
