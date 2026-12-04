/** Runs durable jobs on a Postgres database entry and renders Scalar in production, for the closure acceptance. */
import { defineApp, defineEnv } from "relkit/config";
import { postgres } from "@relkit/postgres";

export default defineApp({
  id: "production-closure",
  env: defineEnv({}),
  database: { default: postgres() },
  server: { apiDocs: { ui: "scalar", enabledInProduction: true } },
});
