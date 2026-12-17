import { defineApp, defineEnv } from "relkit/config";
import { sqlite } from "relkit/database";

export default defineApp({
  id: "entities-package",
  env: defineEnv({}),
  database: { default: sqlite() },
});
