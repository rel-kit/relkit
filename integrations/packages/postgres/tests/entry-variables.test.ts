/** `postgres()` entries of `database` read `<KEY>_DATABASE_URL`, then `DATABASE_URL`; `default` reads `DATABASE_URL`. */
import { envVar } from "relkit/config";
import { providerEntryVariableScenarios } from "../../../../tests/fixtures/providers/entry-variables.ts";
import { postgres } from "../src/index.ts";

providerEntryVariableScenarios("postgres", {
  store: "database",
  make: () => postgres(),
  named: () => postgres({ url: envVar.secret("NEWSLETTER_DATABASE_URL") }),
  field: "url",
  variable: "NEWSLETTER_DATABASE_URL",
});
