/** What an importer supplies to moyasar: the currency it charges in. */
import { s } from "relkit/schema";

export const props = s.object({ currency: s.string() });
