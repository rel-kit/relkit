/** The props of the export: one required, one with a default. */
import { s } from "relkit/schema";

export const props = s.object({
  currency: s.string().default("SAR"),
  sandbox: s.boolean(),
});
