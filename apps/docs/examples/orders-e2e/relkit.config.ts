/** Declares the Orders API that the "Test the Orders API end to end" guide tests; it matches the api template. */
import { defineApp } from "relkit/config";
import { env } from "./src/platform/env.js";

export default defineApp({
  env,
  server: { port: 3000 },
});
