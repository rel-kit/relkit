/** Declares the data-model example's backend independently of inspection tools. */
import { defineApp } from "relkit/config";
import { sqlite } from "relkit/database";
import { env } from "@app/platform/env.js";

export default defineApp({
  env,
  // The database service opens this SQLite file; it reads DATABASE_PATH.
  database: { default: sqlite() },
  server: { port: 3000 },
});
