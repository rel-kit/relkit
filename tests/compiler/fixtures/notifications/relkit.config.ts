import { defineApp, defineEnv } from "relkit/config";
import { sqlite } from "relkit/database";

export default defineApp({
  id: "notifications-app",
  env: defineEnv({}),
  database: { default: sqlite() },
});
