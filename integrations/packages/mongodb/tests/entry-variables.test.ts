/** `mongo()` entries of `database` read `<KEY>_MONGO_URL`, then `MONGO_URL`; `default` reads `MONGO_URL`. */
import { envVar } from "relkit/config";
import { providerEntryVariableScenarios } from "../../../../tests/fixtures/providers/entry-variables.ts";
import { mongo } from "../src/index.ts";

providerEntryVariableScenarios("mongo", {
  store: "database",
  make: () => mongo(),
  named: () => mongo({ url: envVar.secret("NEWSLETTER_MONGO_URL") }),
  field: "url",
  variable: "NEWSLETTER_MONGO_URL",
});
