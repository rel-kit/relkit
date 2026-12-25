/** An entry of `fcm()` reads its own variables, as every provider entry does. */
import { envVar } from "relkit/config";
import { providerEntryVariableScenarios } from "../../../../tests/fixtures/providers/entry-variables.ts";
import { fcm } from "../src/index.ts";

providerEntryVariableScenarios("fcm", {
  make: () => fcm(),
  named: () => fcm({ privateKey: envVar.secret("STAFF_KEY") }),
  field: "privateKey",
  variable: "STAFF_KEY",
});
