/** `mysql()` entries of `database` read `<KEY>_MYSQL_URL`, then `MYSQL_URL`; `default` reads `MYSQL_URL`. */
import { envVar } from "relkit/config";
import { providerEntryVariableScenarios } from "../../../../tests/fixtures/providers/entry-variables.ts";
import { mysql } from "../src/index.ts";

providerEntryVariableScenarios("mysql", {
  store: "database",
  make: () => mysql(),
  named: () => mysql({ url: envVar.secret("NEWSLETTER_MYSQL_URL") }),
  field: "url",
  variable: "NEWSLETTER_MYSQL_URL",
});
