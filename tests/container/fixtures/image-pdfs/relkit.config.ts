/** The api template with one PDF, which the image renders with the fonts and image of the build. */
import { defineApp } from "relkit/config";
import { env } from "@app/platform/env.js";

export default defineApp({
  env,
  server: { port: 3000, maxBodyBytes: 1_048_576 },
});
