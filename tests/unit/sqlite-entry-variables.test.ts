/** `sqlite()` entries of `database` read `<KEY>_DATABASE_PATH`, then `DATABASE_PATH`. */
import { envVar } from "relkit/config";
import { sqlite } from "relkit/database";
import { providerEntryVariableScenarios } from "../fixtures/providers/entry-variables.ts";

providerEntryVariableScenarios("sqlite", {
  store: "database",
  make: () => sqlite(),
  named: () => sqlite({ path: envVar.string("NEWSLETTER_DATABASE_PATH") }),
  field: "path",
  variable: "NEWSLETTER_DATABASE_PATH",
});
