/** The api template with one Postgres database and a relkit/database service whose migration the image test applies. */
import { defineApp } from "relkit/config";
import { postgres } from "@relkit/postgres";
import { env } from "@app/platform/env.js";

export default defineApp({
  env,
  database: { default: postgres() },
  server: { port: 3000, maxBodyBytes: 1_048_576 },
});
