/**
 * Selects the Postgres backend for jobs, schedules and events. The `default`
 * database entry reads the connection string from DATABASE_URL, so every job
 * and event without an explicit connection uses it.
 */
import { defineApp, defineEnv } from "relkit/config";
import { postgres } from "@relkit/postgres";

export default defineApp({
  id: "orders",
  env: defineEnv({}),
  database: { default: postgres() },
});
