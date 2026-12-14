/** The api template with one SQLite database on the runtime's volume and a relkit/database service. */
import { defineApp } from "relkit/config";
import { sqlite } from "relkit/database";
import { env } from "@app/platform/env.js";

export default defineApp({
  env,
  database: { default: sqlite() },
  server: { port: 3000, maxBodyBytes: 1_048_576 },
});
