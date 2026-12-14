/** `redis()` entries of `cache` read `<KEY>_REDIS_URL`, then `REDIS_URL`; `default` reads `REDIS_URL`. */
import { envVar } from "relkit/config";
import { providerEntryVariableScenarios } from "../../../../tests/fixtures/providers/entry-variables.ts";
import { redis } from "../src/index.ts";

providerEntryVariableScenarios("redis", {
  store: "cache",
  make: () => redis(),
  named: () => redis({ url: envVar.secret("NEWSLETTER_REDIS_URL") }),
  field: "url",
  variable: "NEWSLETTER_REDIS_URL",
});
