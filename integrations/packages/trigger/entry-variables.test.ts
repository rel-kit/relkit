/** `trigger()` entries of `providers` read `<KEY>_TRIGGER_*`, then `TRIGGER_*`. */
import { envVar } from "relkit/config";
import { providerEntryVariableScenarios } from "../../../tests/fixtures/providers/entry-variables.ts";
import { trigger } from "./src/index.ts";

providerEntryVariableScenarios("trigger", {
  make: () => trigger(),
  named: () => trigger({ secretKey: envVar.secret("NEWSLETTER_TRIGGER_KEY") }),
  field: "secretKey",
  variable: "NEWSLETTER_TRIGGER_KEY",
});
