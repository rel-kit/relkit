/** What an importer supplies to moyasar. */
import { s } from "relkit/schema";

export const props = s.object({ currency: s.string().default("SAR"), callbackUrl: s.string() });
