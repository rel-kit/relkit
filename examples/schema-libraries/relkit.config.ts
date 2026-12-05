/** Declares an app whose contracts use Zod 4, ArkType, Valibot and Effect Schema side by side. */
import { defineApp } from "relkit/config";
import { postgres } from "@relkit/postgres";
import env from "@app/platform/env.js";

export default defineApp({
  env,
  server: { port: 3000 },
  // The task runs as a job on Postgres; the event has no durable function, so it needs no store.
  database: { default: postgres() },
});
