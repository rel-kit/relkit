/** An entry of `onesignal()` reads its own variables, as every provider entry does. */
import { envVar } from "relkit/config";
import { providerEntryVariableScenarios } from "../../../../tests/fixtures/providers/entry-variables.ts";
import { onesignal } from "../src/index.ts";

providerEntryVariableScenarios("onesignal", {
  make: () => onesignal(),
  named: () => onesignal({ identityKey: envVar.secret("STAFF_KEY") }),
  field: "identityKey",
  variable: "STAFF_KEY",
});
