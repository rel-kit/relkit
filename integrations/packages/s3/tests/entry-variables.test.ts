/** `s3()` entries of `storage` read `<KEY>_S3_*`, then `S3_*`; `default` reads `S3_*`. */
import { envVar } from "relkit/config";
import { providerEntryVariableScenarios } from "../../../../tests/fixtures/providers/entry-variables.ts";
import { s3 } from "../src/index.ts";

providerEntryVariableScenarios("s3", {
  store: "storage",
  make: () => s3(),
  named: () => s3({ bucketName: envVar.string("NEWSLETTER_BUCKET") }),
  field: "bucketName",
  variable: "NEWSLETTER_BUCKET",
});
