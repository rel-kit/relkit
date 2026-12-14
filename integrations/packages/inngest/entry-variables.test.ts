/** `inngest()` entries of `providers` read `<KEY>_INNGEST_*`, then `INNGEST_*`. */
import { envVar } from "relkit/config";
import { providerEntryVariableScenarios } from "../../../tests/fixtures/providers/entry-variables.ts";
import { inngest } from "./src/index.ts";

providerEntryVariableScenarios("inngest", {
  make: () => inngest(),
  named: () => inngest({ baseUrl: envVar.string("NEWSLETTER_INNGEST_ADDRESS") }),
  field: "baseUrl",
  variable: "NEWSLETTER_INNGEST_ADDRESS",
});
