import { defineApp, defineEnv, envVar } from "relkit/config";
import { postgres } from "@relkit/postgres";

export default defineApp({
  id: "deprecated-job-file",
  env: defineEnv({ SERVICE_PORT: envVar.port().default(3000) }),
  // Jobs and schedules run on this Postgres.
  database: { default: postgres({ url: envVar.secret("DATABASE_URL") }) },
});
