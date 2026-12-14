/** Sets the level of each `relkit check` rule; a rule left out keeps its default. */
import { defineApp, defineEnv } from "relkit/config";

export default defineApp({
  env: defineEnv({}),
  check: {
    deprecated: "error",
    idFormat: "warn",
    nameCollision: "error",
    unusedErrors: "warn",
  },
});
